import type { CellObject, WorkBook, WorkSheet } from "@e965/xlsx";
import { pad } from "../DatePicker/dateUtils";

/** A cell as the file gives it: dates are `YYYY-MM-DD` text, an empty cell is `null`. */
export type RawCell = string | number | boolean | null;

export interface RawTable {
  /** Name of the sheet; empty for a text file. */
  name: string;
  /** Every row up to the last filled one, so that an index is also a line number. */
  rows: RawCell[][];
}

export type ReadProblem =
  | "unsupported"
  | "protected"
  | "quotes"
  | "empty"
  | "tooLarge"
  | "tooManyRows";

export class ReadError extends Error {
  constructor(readonly problem: ReadProblem) {
    super(problem);
  }
}

export const ACCEPTED_FILES = ".xlsx,.xls,.xlsm,.xlsb,.ods,.csv,.tsv,.txt";

// The limits are sizes and not rows, because a sheet with few rows can have thousands of empty
// ones. At most they are a few million cells, two or three seconds of reading.
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_UNPACKED_SIZE = 100 * 1024 * 1024;

// SheetJS weighs about a megabyte: it loads only when a spreadsheet is opened.
export const loadSheetJs = () => import("@e965/xlsx");

export const isFilled = (row: RawCell[] | undefined) =>
  row?.some((cell) => cell !== null) ?? false;

const startsWith = (bytes: Uint8Array, ...signature: number[]) =>
  signature.every((byte, index) => bytes[index] === byte);

// The content decides, not the extension: management software often saves a text or an HTML
// table with the .xls extension.
const isZip = (bytes: Uint8Array) => startsWith(bytes, 0x50, 0x4b);
const isXls = (bytes: Uint8Array) => startsWith(bytes, 0xd0, 0xcf, 0x11, 0xe0);

/** What a zip, such as an .xlsx, takes once unpacked: the sum of the sizes in its directory. */
const unpackedSize = (bytes: Uint8Array) => {
  const view = new DataView(bytes.buffer);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) return 0;
  let size = 0;
  let entry = view.getUint32(end + 16, true);
  while (entry + 46 <= end && view.getUint32(entry, true) === 0x02014b50) {
    size += view.getUint32(entry + 24, true);
    const [name, extra, comment] = [28, 30, 32].map((offset) =>
      view.getUint16(entry + offset, true),
    );
    entry += 46 + name + extra + comment;
  }
  return size;
};

const decode = (bytes: Uint8Array) => {
  // "Unicode text" saved by Excel.
  if (startsWith(bytes, 0xff, 0xfe)) {
    return new TextDecoder("utf-16le").decode(bytes);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
};

/** A line drawn only to look like a table, such as ----- or =====. */
const isRule = (line: string) =>
  /^[-=_+| ]+$/.test(line) && /[-=_+]{2}/.test(line);

/** Whether the cell has more text from `index` on. */
const goesOn = (text: string, index: number, delimiter: string) => {
  let next = index;
  while (text[next] === " ") next++;
  return ![undefined, "\n", delimiter].includes(text[next]);
};

/** Splits delimited text into rows; a quoted cell can hold delimiters, quotes and new lines. */
const splitDelimited = (text: string, delimiter: string) => {
  const rows: string[][] = [];
  let row: string[] = [];
  let rowStart = 0;
  let cell = "";
  let quoted = false;
  let strayQuote = false;
  const endRow = (end: number) => {
    rows.push(isRule(text.slice(rowStart, end)) ? [] : [...row, cell]);
    row = [];
    rowStart = end + 1;
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') cell += text[++i];
      else {
        quoted = false;
        // A cell over more lines that goes on after its quotes: they were opened by mistake.
        strayQuote ||= cell.includes("\n") && goesOn(text, i + 1, delimiter);
      }
    } else if (char === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      endRow(i);
    } else {
      cell += char;
    }
  }
  if (cell || row.length > 0) endRow(text.length);
  return { rows, strayQuote: strayQuote || quoted };
};

/** Cells two blanks or more apart, as in text aligned with spaces; not the ones beside a delimiter. */
const IN_COLUMNS = /[^\s,;|] {2,}[^\s,;|]/;

/** Splits text aligned with spaces where two blanks or more line up on every line in columns. */
const splitAligned = (lines: string[]) => {
  const filled = lines.filter((line) => line.trim());
  const inColumns = filled.filter((line) => IN_COLUMNS.test(line));
  // Two blanks in a few lines only are part of their text.
  const isTable =
    inColumns.length >= Math.min(2, filled.length) &&
    inColumns.length * 2 >= filled.length;
  const width = isTable
    ? inColumns.reduce((most, { length }) => Math.max(most, length), 0)
    : 0;
  const starts = [0];
  let blanks = 0;
  for (let column = 0; column < width; column++) {
    if (inColumns.every((line) => (line[column] ?? " ") === " ")) {
      blanks++;
    } else {
      const used = inColumns.filter((line) => line.slice(column).trim());
      // Or a column with a name and no values.
      const isUsed = used.length > 1 || used[0] === inColumns[0];
      if (blanks > 1 && column > blanks && isUsed) starts.push(column);
      blanks = 0;
    }
  }
  return lines.map((line) => {
    if (IN_COLUMNS.test(line)) {
      return starts.map((start, i) => line.slice(start, starts[i + 1]));
    }
    // A title, or a row with one value, stays whole in the column where it starts.
    const indent = line.search(/\S/);
    const before = starts.filter((start) => start > 0 && start <= indent);
    return [...before.map(() => ""), line];
  });
};

/** The delimiter that splits most of the first lines, none when they are aligned with spaces. */
const detectDelimiter = (text: string) => {
  const lines = text.split("\n", 50).filter((line) => line.trim());
  const sample = lines.join("\n");
  // Under a line without commas, the ones in "8,5" and in "Rossi, Mario" belong to the value,
  // unlike those in "Rossi,8", "1, Anna" and "Anna, Roma, Web".
  const isCsv =
    lines[0]?.includes(",") || /\D,\S|,[^\s\d]|\d, +\S|,[^,\n]*, /.test(sample);
  let best = { delimiter: "", lines: 0 };
  for (const delimiter of [";", "\t", "|", ...(isCsv ? [","] : [])]) {
    const split = splitDelimited(sample, delimiter).rows;
    const count = split.filter(({ length }) => length > 1).length;
    if (count > best.lines) best = { delimiter, lines: count };
  }
  const gaps = lines.flatMap((line) => IN_COLUMNS.exec(line)?.[0].length ?? []);
  // When the commas split as many lines, only blanks that differ from line to line show a
  // padded column, as in "Rossi, Mario   Roma": the ones in "1, Anna  Rossi" never change.
  const isPadded = best.delimiter === "," && new Set(gaps).size > 1;
  const isAligned =
    (gaps.length > best.lines || (gaps.length === best.lines && isPadded)) &&
    !text.includes('"') &&
    splitAligned(lines).some(({ length }) => length > 1);
  return isAligned ? "" : best.delimiter;
};

const readText = (source: string): RawTable => {
  let text = source.replace(/\r\n?/g, "\n");
  // Excel reads the delimiter from a first line such as "sep=;".
  const declared = /^sep=(.)\n/i.exec(text)?.[1];
  // Its line stays empty, so that an index is still a line number.
  if (declared) text = text.replace(/^.*/, "");

  const delimiter = declared ?? detectDelimiter(text);
  if (!delimiter && !text.includes('"')) {
    const lines = text.split("\n").map((line) => (isRule(line) ? "" : line));
    return { name: "", rows: splitAligned(lines).map(toCells) };
  }
  const { rows, strayQuote } = splitDelimited(text, delimiter);
  // The rows after a quote left open would end up inside one cell.
  if (strayQuote) throw new ReadError("quotes");
  return { name: "", rows: rows.map(toCells) };
};

// ="00042" is how a CSV keeps the zeros of a code in Excel.
const toCells = (row: string[]) =>
  row.map((cell) => cell.trim().replace(/^="(.*)"$/, "$1") || null);

const hoursAndMinutes = (days: number) => {
  const minutes = Math.round(Math.abs(days) * 24 * 60);
  return `${days < 0 ? "-" : ""}${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
};

type SheetJs = Awaited<ReturnType<typeof loadSheetJs>>;

const toCell = (
  cell: CellObject,
  { SSF }: SheetJs,
  date1904: boolean,
): RawCell => {
  // A formula that a program wrote without its result is an empty cell for SheetJS.
  if (cell.t === "e" || (cell.t === "z" && cell.f)) return cell.w ?? "#N/A";
  if (cell.t === "b") return Boolean(cell.v);
  if (cell.t !== "n") return String(cell.v ?? "").trim() || null;

  const value = Number(cell.v);
  const format = String(cell.z ?? "");
  if (SSF.is_date(format)) {
    // Durations ([h]:mm) and times of day have no date.
    if (/\[h+\]/i.test(format) || Math.abs(value) < 1) {
      return hoursAndMinutes(value);
    }
    const date = SSF.parse_date_code(value, { date1904 });
    if (!date) return value;
    const day = `${date.y}-${pad(date.m)}-${pad(date.d)}`;
    return date.H || date.M ? `${day} ${pad(date.H)}:${pad(date.M)}` : day;
  }
  // 00042 or M0042 shown with a format of zeros is a code: without them it is another one.
  if (/^(?:"[^"]*"|\\.)*0{2,}$/.test(format)) return cell.w ?? value;
  // What the person reads in the cell: 50% is 50, and 0.1 + 0.2 is 0.3. A % written as text,
  // as in 0"%", does not multiply.
  const isPercent = format.replace(/"[^"]*"|\\./g, "").includes("%");
  return Number((isPercent ? value * 100 : value).toPrecision(15));
};

const toRows = (
  sheet: WorkSheet,
  sheetJs: SheetJs,
  date1904: boolean,
): RawCell[][] => {
  const cells: CellObject[][] = sheet["!data"] ?? [];
  const rows = Array.from(cells, (row) => {
    const values: RawCell[] = [];
    row?.forEach((cell, column) => {
      values[column] = toCell(cell, sheetJs, date1904);
    });
    return Array.from(values, (value) => value ?? null);
  });
  // A cell merged over several rows belongs to each of them.
  for (const { s: start, e: end } of sheet["!merges"] ?? []) {
    const value = rows[start.r]?.[start.c] ?? null;
    for (let row = start.r + 1; row <= end.r && value !== null; row++) {
      if (isFilled(rows[row])) rows[row][start.c] = value;
    }
  }
  return rows;
};

const readWorkbook = async (
  source: Uint8Array | string,
): Promise<RawTable[]> => {
  const sheetJs = await loadSheetJs();
  let workbook: WorkBook;
  try {
    workbook = sheetJs.read(source, {
      type: typeof source === "string" ? "string" : "array",
      dense: true,
      cellNF: true,
      // For the formulas without a result, which only `sheetStubs` keeps.
      cellFormula: true,
      sheetStubs: true,
      cellHTML: false,
      // Values in an HTML table stay text: SheetJS would read 1.234,50 the American way.
      raw: true,
    });
  } catch (error) {
    throw new ReadError(
      /password/i.test(String(error)) ? "protected" : "unsupported",
    );
  }
  const date1904 = Boolean(workbook.Workbook?.WBProps?.date1904);
  return workbook.SheetNames.filter(
    (_, index) => !workbook.Workbook?.Sheets?.[index]?.Hidden,
  ).map((name) => ({
    name,
    rows: toRows(workbook.Sheets[name], sheetJs, date1904),
  }));
};

/** An HTML page with letters for its entities, such as &egrave;: SheetJS knows only a few. */
const withoutEntities = (html: string) =>
  new DOMParser().parseFromString(html, "text/html").documentElement.outerHTML;

/** A formatted but empty sheet can go on for a million rows. */
const withoutEmptyEnd = (rows: RawCell[][]) =>
  rows.slice(
    0,
    rows.reduce((end, row, index) => (isFilled(row) ? index + 1 : end), 0),
  );

/** Reads the tables of a file: one per visible sheet, or one for a text file. */
export const readTables = async (
  file: File,
  maxRows: number,
): Promise<RawTable[]> => {
  if (file.size > MAX_FILE_SIZE) throw new ReadError("tooLarge");
  const bytes = new Uint8Array(await file.arrayBuffer());

  let tables: RawTable[];
  if (isZip(bytes) && unpackedSize(bytes) > MAX_UNPACKED_SIZE) {
    throw new ReadError("tooManyRows");
  }
  // An .xls is not compressed: the limit on the file is enough.
  if (isZip(bytes) || isXls(bytes)) {
    tables = await readWorkbook(bytes);
  } else {
    const text = decode(bytes);
    if (text.includes("\0") || /^(%PDF|\{\\rtf)/.test(text)) {
      throw new ReadError("unsupported");
    }
    if (/^\s*<(?:\?xml|workbook)/i.test(text)) {
      tables = await readWorkbook(text);
    } else if (/^\s*</.test(text)) {
      tables = await readWorkbook(withoutEntities(text));
    } else {
      tables = [readText(text)];
    }
  }

  tables = tables
    .map(({ name, rows }) => ({ name, rows: withoutEmptyEnd(rows) }))
    .filter(({ rows }) => rows.length > 0);
  if (tables.length === 0) throw new ReadError("empty");
  // One row more than the limit is the header.
  if (tables.some(({ rows }) => rows.filter(isFilled).length > maxRows + 1)) {
    throw new ReadError("tooManyRows");
  }
  return tables;
};
