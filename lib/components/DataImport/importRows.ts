import { parseIsoDate, toDisplay } from "../DatePicker/dateUtils";
import type {
  DataImportField,
  DataImportProblem,
  DataImportRow,
  DataImportValue,
} from "./DataImport";
import {
  convertCell,
  normalize,
  styleOf,
  type ColumnStyle,
} from "./convertRows";
import type { Mapping } from "./matchColumns";
import { isFilled, type RawCell, type RawTable } from "./readTables";
import type { DataImportText } from "./text";

export interface SheetState extends RawTable {
  id: string;
  included: boolean;
  mapping: Mapping;
}

export interface ImportCell {
  /** What the file says. */
  original: RawCell;
  /** What the file says, or its correction. */
  raw: RawCell;
  value: DataImportValue;
  problem?: string;
  /** Where the correction of this cell is kept. */
  fixKey: string;
}

export interface ImportRow extends Omit<DataImportRow, "values"> {
  sheetId: string;
  cells: Record<string, ImportCell>;
  /** What the app refused about the whole row. */
  problem?: string;
}

/** Corrections typed by the person, by `fixKey`. */
export type Fixes = Partial<Record<string, string>>;

/** The names of the columns, to tell the sheets made alike; none without a header row. */
export const headersOf = ({ rows, mapping }: SheetState) => {
  const headers = rows[mapping.headerRow];
  return isFilled(headers) ? JSON.stringify(headers) : undefined;
};

/** A value as the person reads it. */
export const showValue = (
  value: RawCell,
  field: DataImportField | undefined,
  language: "en" | "it",
  text: DataImportText,
) => {
  if (value === null) return "";
  if (typeof value === "boolean") return value ? text.yes : text.no;
  if (typeof value === "number") {
    // Ungrouped like in Excel: employee number 5001 is not "5,001".
    return value.toLocaleString(language, {
      maximumFractionDigits: 10,
      useGrouping: false,
    });
  }
  if (field?.type === "date") return toDisplay(parseIsoDate(value)) || value;
  return (
    field?.options?.find((option) => option.value === value)?.label ?? value
  );
};

/** How `showValue` writes numbers and dates, and so how a correction is read. */
export const styleIn = (language: "en" | "it"): ColumnStyle => ({
  decimal: language === "it" ? "," : ".",
  dayFirst: true,
});

export const missingFields = (fields: DataImportField[], sheet: SheetState) =>
  fields.filter(
    ({ key, required }) => required && !(key in sheet.mapping.columns),
  );

export const hasProblem = (row: ImportRow) =>
  Boolean(row.problem) || Object.values(row.cells).some((cell) => cell.problem);

export const isCorrected = ({ raw, original }: ImportCell) => raw !== original;

export const rowIdOf = ({ id }: SheetState, line: number) => `${id}:${line}`;

const toCell = (
  raw: RawCell,
  rowKey: string,
  field: DataImportField,
  style: ColumnStyle,
  typedStyle: ColumnStyle,
  fixes: Fixes,
  text: DataImportText,
): ImportCell => {
  // The same unknown option is corrected once for every row that has it.
  const valueKey = `${field.key}|${raw}`;
  const isUnknownOption =
    field.type === "choice" &&
    convertCell(raw, field, style).problem === "choice";
  const fixKey = isUnknownOption && !(rowKey in fixes) ? valueKey : rowKey;
  const fixed = fixes[fixKey];
  const { value, problem } =
    fixed === undefined
      ? convertCell(raw, field, style)
      : convertCell(fixed.trim() || null, field, typedStyle);
  const refusal = value === null ? undefined : field.validate?.(value);
  return {
    original: raw,
    raw: fixed === undefined ? raw : fixed.trim() || null,
    value,
    fixKey,
    problem: problem ? text.valueProblem[problem] : refusal,
  };
};

/** The rows of a sheet with their values converted, corrections and refusals included. */
export const rowsOf = (
  sheet: SheetState,
  file: string,
  fields: DataImportField[],
  fixes: Fixes,
  refused: DataImportProblem[],
  language: "en" | "it",
  text: DataImportText,
): ImportRow[] => {
  const typedStyle = styleIn(language);
  const { headerRow, columns } = sheet.mapping;
  const body = sheet.rows.slice(headerRow + 1);
  const matched = fields
    .filter(({ key }) => key in columns)
    .map((field) => {
      const column = columns[field.key];
      const values = body.map((row) => row[column] ?? null);
      return { field, column, values, style: styleOf(values, typedStyle) };
    });

  const refusedByRow = new Map<string, DataImportProblem[]>();
  for (const problem of refused) {
    const { rowId } = problem;
    refusedByRow.set(rowId, [...(refusedByRow.get(rowId) ?? []), problem]);
  }

  return body.flatMap((_, index) => {
    // Notes written beside the data are not rows to import.
    if (matched.every(({ values }) => values[index] === null)) return [];
    const line = headerRow + index + 2;
    const id = rowIdOf(sheet, line);
    const answers = refusedByRow.get(id) ?? [];
    const cells: Record<string, ImportCell> = {};
    for (const { field, column, values, style } of matched) {
      // With the column: a correction belongs to the cell it was typed in.
      const key = `${id}:${column}:${field.key}`;
      const raw = values[index];
      const cell = toCell(raw, key, field, style, typedStyle, fixes, text);
      const answer = answers.find((problem) => problem.field === field.key);
      // An option the app refused is corrected on its own row only.
      cells[field.key] = answer
        ? { ...cell, problem: answer.message, fixKey: key }
        : cell;
    }
    const problem = answers.find(
      ({ field }) => field === undefined || !(field in cells),
    )?.message;
    return [
      { id, sheetId: sheet.id, file, sheet: sheet.name, line, cells, problem },
    ];
  });
};

const TOTALS = new Set([
  "total",
  "totals",
  "grand total",
  "grand totals",
  "sum",
  "totale",
  "totali",
  "totale generale",
  "totale complessivo",
  "somma",
]);

/** Whether the row sums the ones above: there is nothing to import in it. */
export const isTotalRow = (row: RawCell[]) =>
  TOTALS.has(
    normalize(row.find((cell) => cell !== null)).replace(/^sub ?/, ""),
  );

/** Reports the values of `unique` fields that an earlier row already has. */
export const flagRepeats = (
  rows: ImportRow[],
  fields: DataImportField[],
  text: DataImportText,
): ImportRow[] => {
  const unique = fields.filter((field) => field.unique);
  const owners = new Map<string, ImportRow>();
  return rows.map((row) => {
    const repeated = unique.flatMap(({ key }) => {
      const cell = row.cells[key];
      if (!cell || cell.problem || cell.value === null) return [];
      const value = `${key}|${String(cell.value).toLowerCase()}`;
      const owner = owners.get(value);
      if (!owner) {
        owners.set(value, row);
        return [];
      }
      const isSameSheet = owner.sheetId === row.sheetId;
      const problem = text.repeated(
        owner.line,
        isSameSheet ? "" : [owner.file, owner.sheet].filter(Boolean).join(", "),
      );
      return [[key, { ...cell, problem }] as const];
    });
    return repeated.length === 0
      ? row
      : { ...row, cells: { ...row.cells, ...Object.fromEntries(repeated) } };
  });
};

export const toImportedRow = (
  { id, file, sheet, line, cells }: ImportRow,
  fields: DataImportField[],
): DataImportRow => ({
  id,
  file,
  sheet,
  line,
  values: Object.fromEntries(
    fields.map(({ key }) => [key, cells[key]?.value ?? null]),
  ),
});
