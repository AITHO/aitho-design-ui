import { isValidYmd, toIsoDate } from "../DatePicker/dateUtils";
import type { DataImportField, DataImportValue } from "./DataImport";
import type { RawCell } from "./readTables";

export type ValueProblem =
  | "required"
  | "number"
  | "date"
  | "boolean"
  | "choice"
  | "cell";

type DecimalMark = "," | ".";

/** How a column writes its values, read from the values that leave no doubt. */
export interface ColumnStyle {
  decimal: DecimalMark;
  dayFirst: boolean;
}

/** Lowercase words without accents and punctuation, so that "Cod. Fiscale" is "cod fiscale". */
export const normalize = (value: RawCell | undefined) =>
  String(value ?? "")
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const YES = new Set(["si", "s", "yes", "y", "true", "vero", "x", "1"]);
const NO = new Set(["no", "n", "false", "falso", "0"]);

// Currency, percent, spaces and the Swiss thousands mark; (12) and 12- are negative.
const cleanNumber = (text: string) =>
  text
    .replace(/\p{Sc}|\bEUR\b|\bCHF\b|\bUSD\b|[%\s'’]/gu, "")
    .replace(/^\((.+)\)$/, "-$1")
    .replace(/^(.+)-$/, "-$1");

/** The decimal mark of a number, or undefined when 1.234 could be read both ways. */
const decimalMarkOf = (number: string): DecimalMark | undefined => {
  // The dots of a note, such as "ca. 5" or "n.d.", say nothing about the numbers of the column.
  if (!/^[+-]?[\d.,]*$/.test(number)) return undefined;
  const marks = (number.match(/[.,]/g) ?? []) as DecimalMark[];
  if (marks.length === 0) return undefined;
  const last = marks[marks.length - 1];
  if (marks.length > 1) {
    const thousands = marks[0] === last;
    if (!thousands) return last;
    return last === "," ? "." : ",";
  }
  return /^[+-]?[1-9]\d{0,2}[.,]\d{3}$/.test(number) ? undefined : last;
};

const parseNumber = (text: string, fallback: DecimalMark) => {
  const time = /^(-?)(\d+):([0-5]\d)$/.exec(text.trim());
  if (time) {
    const hours = Number(time[2]) + Number(time[3]) / 60;
    return time[1] ? -hours : hours;
  }
  // Between two digits only the thousands can be marked: "8 30", "7'30" and "12€50" are not numbers.
  const units = text.replace(/^\D*\d{1,3}(?:[\s'’]\d{3})+(?!\d)/, "0");
  if (/\d[^\d.,]+\d/.test(units)) return undefined;
  const number = cleanNumber(text);
  const decimal = decimalMarkOf(number) ?? fallback;
  const digits = number.replace(/^[+-]/, "");
  const pattern =
    decimal === ","
      ? /^(\d+|\d{1,3}(\.\d{3})+)?(,\d+)?$/
      : /^(\d+|\d{1,3}(,\d{3})+)?(\.\d+)?$/;
  if (!digits || !pattern.test(digits)) return undefined;
  return Number(
    number.replace(decimal === "," ? /\./g : /,/g, "").replace(",", "."),
  );
};

const TIME = String.raw`(?:[ T]+\d{1,2}[:.]\d{2}.*)?$`;
const YEAR_FIRST = new RegExp(
  String.raw`^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})${TIME}`,
);
const ONLY_DIGITS = new RegExp(String.raw`^(\d{4})(\d{2})(\d{2})${TIME}`);
const YEAR_LAST = new RegExp(
  String.raw`^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})${TIME}`,
);

const parseDate = (text: string, dayFirst: boolean) => {
  let y: string, m: string, d: string;
  const iso = YEAR_FIRST.exec(text) ?? ONLY_DIGITS.exec(text);
  const typed = YEAR_LAST.exec(text);
  if (iso) [, y, m, d] = iso;
  else if (typed && dayFirst) [, d, m, y] = typed;
  else if (typed) [, m, d, y] = typed;
  else return undefined;
  let year = Number(y);
  // Like Excel: 29 is 2029, 30 is 1930.
  if (y.length === 2) year += year < 30 ? 2000 : 1900;
  const day = { y: year, m: Number(m) - 1, d: Number(d) };
  return isValidYmd(day) ? toIsoDate(day) : undefined;
};

/** Reads the style of a column from most of its values; `fallback` is used when they don't settle it. */
export const styleOf = (
  values: RawCell[],
  fallback: ColumnStyle,
): ColumnStyle => {
  let commas = 0;
  let daysFirst = 0;
  for (const value of values) {
    if (typeof value !== "string") continue;
    const mark = decimalMarkOf(cleanNumber(value));
    if (mark) commas += mark === "," ? 1 : -1;
    const date = YEAR_LAST.exec(value);
    if (date) {
      daysFirst += Number(Number(date[1]) > 12) - Number(Number(date[2]) > 12);
    }
  }
  const decimal = commas > 0 ? "," : ".";
  return {
    decimal: commas === 0 ? fallback.decimal : decimal,
    dayFirst: daysFirst === 0 ? fallback.dayFirst : daysFirst > 0,
  };
};

/** The words of an option, with the sign: -10 is not 10. */
const optionName = (text: string) =>
  (/^[-–−]\d/.test(text) ? "-" : "") + normalize(text);

/** Finds an option as written, or else by its words when no other option has the same ones. */
const findOption = (
  text: string,
  options: NonNullable<DataImportField["options"]>,
) => {
  const find = (isIt: (known: string) => boolean) =>
    options.filter(({ value, label = value, aliases = [] }) =>
      [value, label, ...aliases].some(isIt),
    );
  const written = find((known) => known === text);
  if (written.length > 0) return written[0].value;
  const name = optionName(text);
  const alike = name ? find((known) => optionName(known) === name) : [];
  return alike.length === 1 ? alike[0].value : undefined;
};

/** Converts a cell to the type of its field. */
export const convertCell = (
  raw: RawCell,
  { type, required, options = [] }: DataImportField,
  { decimal, dayFirst }: ColumnStyle,
): { value: DataImportValue; problem?: ValueProblem } => {
  // A dash is how many reports write "nothing".
  if (raw === null || /^[-–—]+$/.test(String(raw))) {
    return { value: null, problem: required ? "required" : undefined };
  }
  const text = String(raw);
  const name = normalize(raw);
  // An Excel formula that failed, such as #N/A or #REF!.
  if (/^#[\p{Lu}\d/]+[!?]?$/u.test(text) && /[!?]$|^#N/.test(text)) {
    return { value: null, problem: "cell" };
  }

  let value: DataImportValue | undefined;
  switch (type) {
    case "number":
      value = typeof raw === "string" ? parseNumber(raw, decimal) : undefined;
      if (typeof raw === "number") value = raw;
      break;
    case "date":
      value = parseDate(text, dayFirst);
      break;
    case "boolean":
      if (YES.has(name)) value = true;
      if (NO.has(name)) value = false;
      break;
    case "choice":
      value = findOption(text, options);
      break;
    default:
      return { value: text };
  }
  return value === undefined ? { value: null, problem: type } : { value };
};
