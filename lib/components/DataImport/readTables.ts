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

/** Splits delimited text into rows; a quoted cell can hold delimiters, quotes and new lines. */
const splitDelimited = (text: string, delimiter: string) => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (char === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell || row.length > 0) rows.push([...row, cell]);
  return { rows, unclosedQuote: quoted };
};

/** The delimiter that splits most of the first lines into the same number of cells. */
const detectDelimiter = (text: string) => {
  const sample = text.split("\n", 50).join("\n");
  let best = { delimiter: "", lines: 0 };
  for (const delimiter of [";", "\t", "|", ","]) {
    const lines = new Map<number, number>();
    for (const { length } of splitDelimited(sample, delimiter).rows) {
      if (length > 1) lines.set(length, (lines.get(length) ?? 0) + 1);
    }
    const most = Math.max(0, ...lines.values());
    if (most > best.lines) best = { delimiter, lines: most };
  }
  return best.delimiter;
};

/** Cuts text aligned with spaces where every line has at least two blanks in the same place. */
const splitAligned = (lines: string[]) => {
  const filled = lines.filter((line) => line.trim());
  const width = Math.max(0, ...filled.map((line) => line.length));
  const starts = [0];
  let blanks = 0;
  for (let column = 0; column < width; column++) {
    if (filled.every((line) => (line[column] ?? " ") === " ")) {
      blanks++;
    } else {
      if (blanks > 1 && column > blanks) starts.push(column);
      blanks = 0;
    }
  }
  return lines.map((line) =>
    starts.map((start, index) => line.slice(start, starts[index + 1])),
  );
};

const readText = (source: string): RawTable => {
  let text = source.replace(/\r\n?/g, "\n");
  // First line that Excel writes, or expects, to name the delimiter.
  const declared = /^sep=(.)\n/i.exec(text)?.[1];
  if (declared) text = text.replace(/^.*/, "");
  // Lines drawn only to look like a table (-----, =====) become empty ones.
  text = text.replace(/^[-=_+| ]+$/gm, (line) =>
    /[-=_+]{2}/.test(line) ? "" : line,
  );

  const delimiter = declared ?? detectDelimiter(text);
  // In text aligned with spaces the commas are decimal marks.
  if ((!delimiter || delimiter === ",") && !text.includes('"')) {
    const rows = splitAligned(text.split("\n"));
    if (!delimiter || rows[0].length > 1) {
      return { name: "", rows: rows.map(toCells) };
    }
  }
  const { rows, unclosedQuote } = splitDelimited(text, delimiter);
  // Every row after a quote left open would end up inside one cell.
  if (unclosedQuote) throw new ReadError("quotes");
  return { name: "", rows: rows.map(toCells) };
};

const toCells = (row: string[]) => row.map((cell) => cell.trim() || null);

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
  if (cell.t === "e") return cell.w ?? "#N/A";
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
  // 00042 shown with a format of zeros is a code: without the zeros it is another one.
  if (/^0{2,}$/.test(format)) return cell.w ?? value;
  // What the person reads in the cell: 50% is 50, and 0.1 + 0.2 is 0.3.
  return Number((format.includes("%") ? value * 100 : value).toPrecision(15));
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
      cellFormula: false,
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
    tables = /^\s*</.test(text) ? await readWorkbook(text) : [readText(text)];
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
