import type { DataImportField } from "./DataImport";
import { convertCell, normalize } from "./convertRows";
import { isFilled, type RawCell } from "./readTables";

/** Where the data of a table is: its header row and the column of each field. */
export interface Mapping {
  /** Index of the header row, -1 when the table has none. */
  headerRow: number;
  /** Column index of each matched field, by field key. */
  columns: Record<string, number>;
  /** Keys of the fields matched by a similar name, by one of two equal names or by their values. */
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
  const chosen: typeof pairs = [];
  for (const pair of pairs
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)) {
    const { key, column } = pair;
    if (key in columns || Object.values(columns).includes(column)) continue;
    columns[key] = column;
    chosen.push(pair);
  }
  const used = new Set(Object.values(columns));
  const free = pairs.filter(({ column }) => !used.has(column));
  // Also when a column left out has as good a name, such as a second "Hours".
  const guessed = chosen
    .filter(
      ({ key, score }) =>
        score < CERTAIN ||
        free.some((other) => other.key === key && other.score === score),
    )
    .map(({ key }) => key);
  const total = chosen.reduce((sum, { score }) => sum + score, 0);
  return { columns, guessed, total };
};

/** The filled cells of each column. One pass, because a huge sheet can be almost empty. */
const cellsByColumn = (rows: RawCell[][]) => {
  const cells = new Map<number, RawCell[]>();
  for (const row of rows) {
    row.forEach((cell, column) => {
      if (cell === null) return;
      const known = cells.get(column);
      if (known) known.push(cell);
      else cells.set(column, [cell]);
    });
  }
  return cells;
};

/** Fields with options are recognised by their values too, when only one column can be theirs. */
const addByValues = (
  rows: RawCell[][],
  fields: DataImportField[],
  { headerRow, columns, guessed }: Mapping,
): Mapping => {
  const used = new Set(Object.values(columns));
  const free = [...cellsByColumn(rows.slice(headerRow + 1))].filter(
    ([column]) => !used.has(column),
  );
  const pairs = fields
    .filter(({ key, type }) => type === "choice" && !(key in columns))
    .flatMap((field) =>
      free
        .filter(([, cells]) => {
          const read = (cell: RawCell) => convertCell(cell, field, ANY_STYLE);
          return (
            cells.every((cell) => read(cell).problem !== "choice") &&
            cells.some((cell) => read(cell).value !== null)
          );
        })
        .map(([column]) => ({ key: field.key, column })),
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
  const below = cellsByColumn(rows.slice(Math.max(headerRow, 0)));
  return [...cellsByColumn(rows).keys()]
    .sort((a, b) => a - b)
    .map((index) => ({
      index,
      letters: columnLetters(index),
      length: (below.get(index) ?? []).reduce<number>(
        (most, cell) => Math.max(most, String(cell).length),
        0,
      ),
    }));
};
