import type { DataImportField } from "./DataImport";
import { convertCell, normalize } from "./convertRows";
import { isFilled, type RawCell } from "./readTables";

/** Where the data of a table is: its header row and the column of each field. */
export interface Mapping {
  /** Index of the header row, -1 when the table has none. */
  headerRow: number;
  /** Column index of each matched field, by field key. */
  columns: Record<string, number>;
  /** Keys of the fields matched by a similar name or by their values, for the person to check. */
  guessed: string[];
}

const HEADER_SEARCH_ROWS = 30;
const CERTAIN = 4;
const MIN_SIMILARITY = 0.8;
// Options are compared as text, so how the column writes numbers and dates does not matter.
const ANY_STYLE = { decimal: ".", dayFirst: true } as const;

const pairsOf = (text: string) =>
  Array.from({ length: text.length - 1 }, (_, i) => text.slice(i, i + 2));

/** Dice coefficient on letter pairs: 1 for the same text, 0 for nothing in common. */
const similarity = (a: string, b: string) => {
  const left = pairsOf(a);
  const right = pairsOf(b);
  const total = left.length + right.length;
  const common = left.filter((pair) => {
    const found = right.indexOf(pair);
    if (found >= 0) right.splice(found, 1);
    return found >= 0;
  });
  return total === 0 ? 0 : (2 * common.length) / total;
};

/** The same for "residui" and "residuo", for "hours" and "hour". */
const stemOf = (word: string) =>
  word.length > 2 ? word.replace(/(e?s|[aeio])$/, "") : word;

const scoreName = (name: string, header: string) => {
  if (name === header) return CERTAIN;
  const close = similarity(name, header);
  const nameWords = name.split(" ");
  const headerWords = header.split(" ");
  const [short, long] =
    nameWords.length < headerWords.length
      ? [nameWords, headerWords]
      : [headerWords, nameWords];
  const stems = new Set(long.map(stemOf));
  const contained = short.every((word) => stems.has(stemOf(word)));
  // "Cod Fisc" for "Codice fiscale".
  const abbreviated =
    short.length === long.length &&
    headerWords.every(
      (word, i) => word.length > 2 && nameWords[i].startsWith(word),
    );
  if (contained || abbreviated) return 2 + close;
  return close >= MIN_SIMILARITY ? close : 0;
};

const scoreField = (field: DataImportField, header: string) =>
  Math.max(
    ...[field.label, field.key, ...(field.aliases ?? [])].map((name) =>
      scoreName(normalize(name), header),
    ),
  );

const matchRow = (row: RawCell[], fields: DataImportField[]) => {
  const pairs = row.flatMap((cell, column) => {
    const header = normalize(cell);
    if (typeof cell !== "string" || !header) return [];
    return fields.map(({ key }, index) => ({
      key,
      column,
      score: scoreField(fields[index], header),
    }));
  });
  const columns: Record<string, number> = {};
  const guessed: string[] = [];
  let total = 0;
  for (const { key, column, score } of pairs
    .filter((pair) => pair.score > 0)
    .sort((a, b) => b.score - a.score)) {
    if (key in columns || Object.values(columns).includes(column)) continue;
    columns[key] = column;
    total += score;
    if (score < CERTAIN) guessed.push(key);
  }
  return { columns, guessed, total };
};

/** Fields with options are recognised by their values too, when only one column can be theirs. */
const addByValues = (
  rows: RawCell[][],
  fields: DataImportField[],
  { headerRow, columns, guessed }: Mapping,
): Mapping => {
  const body = rows.slice(headerRow + 1);
  const width = body.reduce((most, row) => Math.max(most, row.length), 0);
  const used = Object.values(columns);
  const free = Array.from({ length: width }, (_, column) => column).filter(
    (column) => !used.includes(column),
  );
  const pairs = fields
    .filter(({ key, type }) => type === "choice" && !(key in columns))
    .flatMap((field) =>
      free
        .filter((column) => {
          const read = (row: RawCell[]) =>
            convertCell(row[column] ?? null, field, ANY_STYLE);
          return (
            body.every((row) => read(row).problem !== "choice") &&
            body.some((row) => read(row).value !== null)
          );
        })
        .map((column) => ({ key: field.key, column })),
    )
    .filter(
      ({ key, column }, _, all) =>
        all.filter((pair) => pair.key === key || pair.column === column)
          .length === 1,
    );
  return {
    headerRow,
    columns: {
      ...columns,
      ...Object.fromEntries(pairs.map(({ key, column }) => [key, column])),
    },
    guessed: [...guessed, ...pairs.map(({ key }) => key)],
  };
};

/** Matches the columns to the fields, on the given header row; `score` tells how well they fit. */
export const mapColumns = (
  rows: RawCell[][],
  fields: DataImportField[],
  headerRow: number,
): Mapping & { score: number } => {
  const { total, ...match } = matchRow(rows[headerRow] ?? [], fields);
  return {
    ...addByValues(rows, fields, { headerRow, ...match }),
    score: total,
  };
};

/** Finds the header row and matches its columns; `score` tells how well the table fits. */
export const detectMapping = (
  rows: RawCell[][],
  fields: DataImportField[],
): Mapping & { score: number } => {
  const first = rows.findIndex(isFilled);
  let headerRow = first;
  let best = 0;
  rows.slice(first, first + HEADER_SEARCH_ROWS).forEach((row, index) => {
    const { total } = matchRow(row, fields);
    if (total > best) {
      best = total;
      headerRow = first + index;
    }
  });
  // Nothing recognised and numbers in the first row: it is already data.
  const isData = rows[first]?.some(
    (cell) => cell !== null && /^[\d.,/:+-]+$/.test(String(cell)),
  );
  return mapColumns(rows, fields, best === 0 && isData ? -1 : headerRow);
};

/** Name of a column in a spreadsheet: A, B, … Z, AA. */
export const columnLetters = (column: number): string =>
  (column >= 26 ? columnLetters(Math.floor(column / 26) - 1) : "") +
  String.fromCodePoint(65 + (column % 26));

export interface Column {
  index: number;
  letters: string;
  /** Characters of its longest cell, from the header row down. */
  length: number;
}

/** The columns that hold something. */
export const columnsOf = (rows: RawCell[][], headerRow: number): Column[] => {
  const width = rows.reduce((most, row) => Math.max(most, row.length), 0);
  return Array.from({ length: width }, (_, index) => {
    const lengths = rows.map((row, line) => {
      const cell = row[index] ?? null;
      if (cell === null) return -1;
      return line < headerRow ? 0 : String(cell).length;
    });
    const length = lengths.reduce((most, size) => Math.max(most, size), -1);
    return { index, letters: columnLetters(index), length };
  }).filter(({ length }) => length >= 0);
};
