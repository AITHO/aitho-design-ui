import { describe, expect, it } from "vitest";
import type { DataImportField } from "./DataImport";
import { convertCell, styleOf, type ColumnStyle } from "./convertRows";
import type { RawCell } from "./readTables";

const IT: ColumnStyle = { decimal: ",", dayFirst: true };
const EN: ColumnStyle = { decimal: ".", dayFirst: true };

const convert = (
  raw: RawCell,
  field: Partial<DataImportField> = {},
  style = IT,
) => convertCell(raw, { key: "k", label: "L", ...field }, style);

describe("convertCell, numbers", () => {
  it.each<[RawCell, number]>([
    [12.5, 12.5],
    ["12,5", 12.5],
    ["12.50", 12.5],
    ["1.234,56", 1234.56],
    ["1,234.56", 1234.56],
    ["1.234.567", 1234567],
    ["1'234.50", 1234.5],
    ["€ 1.200,00", 1200],
    ["50 %", 50],
    ["(12,5)", -12.5],
    ["12,5-", -12.5],
    ["-3", -3],
    ["0,125", 0.125],
    ["8:30", 8.5],
    ["-1:15", -1.25],
  ])("reads %s as %s", (raw, value) => {
    expect(convert(raw, { type: "number" })).toEqual({ value });
  });

  it("reads 1.234 as the column does", () => {
    const number: Partial<DataImportField> = { type: "number" };
    expect(convert("1.234", number, IT).value).toBe(1234);
    expect(convert("1.234", number, EN)).toEqual({ value: 1.234 });
    expect(convert("1.234", number, styleOf(["12.5", "1.234"], IT))).toEqual({
      value: 1.234,
    });
  });

  it.each(["abc", "12 ore", "1.23.4", "1,2,3", "€", true])(
    "refuses %s",
    (raw) => {
      expect(convert(raw, { type: "number" }).problem).toBe("number");
    },
  );
});

describe("convertCell, dates", () => {
  it.each([
    ["2026-10-31", "2026-10-31"],
    ["2026-10-31 18:00", "2026-10-31"],
    ["20261031", "2026-10-31"],
    ["31/10/2026", "2026-10-31"],
    ["31.10.26", "2026-10-31"],
    ["1-2-1985", "1985-02-01"],
    ["01/02/85 08.30", "1985-02-01"],
  ])("reads %s as %s", (raw, value) => {
    expect(convert(raw, { type: "date" })).toEqual({ value });
  });

  it("reads month first when the column does", () => {
    const style = styleOf(["01/02/2026", "10/31/2026"], IT);
    expect(convert("01/02/2026", { type: "date" }, style).value).toBe(
      "2026-01-02",
    );
  });

  it.each(["31/02/2026", "soon", 12, "10/2026"])("refuses %s", (raw) => {
    expect(convert(raw, { type: "date" }).problem).toBe("date");
  });
});

describe("convertCell, other types", () => {
  it.each<[RawCell, boolean]>([
    ["Sì", true],
    ["x", true],
    [1, true],
    [true, true],
    ["NO", false],
    [0, false],
  ])("reads %s as %s", (raw, value) => {
    expect(convert(raw, { type: "boolean" })).toEqual({ value });
  });

  it("refuses an unknown yes or no", () => {
    expect(convert("forse", { type: "boolean" }).problem).toBe("boolean");
  });

  it("finds an option by value, label or alias, as written first", () => {
    const field: Partial<DataImportField> = {
      type: "choice",
      options: [
        { value: "FULL_TIME", label: "Tempo pieno", aliases: ["Full-time"] },
        { value: "A+" },
        { value: "A-" },
      ],
    };
    expect(convert("full time", field).value).toBe("FULL_TIME");
    expect(convert("TEMPO PIENO", field).value).toBe("FULL_TIME");
    expect(convert("A-", field).value).toBe("A-");
    expect(convert("?", field).problem).toBe("choice");
  });

  it("tells apart choices written as symbols", () => {
    const field: Partial<DataImportField> = {
      type: "choice",
      options: [
        { value: "EUR", aliases: ["€"] },
        { value: "USD", aliases: ["$"] },
      ],
    };
    expect(convert("$", field).value).toBe("USD");
    expect(convert("€", field).value).toBe("EUR");
    expect(convert("£", field).problem).toBe("choice");
  });

  it("keeps text as written", () => {
    expect(convert("00042")).toEqual({ value: "00042" });
    expect(convert(3331234567)).toEqual({ value: "3331234567" });
    expect(convert("#1")).toEqual({ value: "#1" });
  });

  it("asks for a required value, dashes included", () => {
    expect(convert(null, { required: true }).problem).toBe("required");
    expect(convert("-", { required: true }).problem).toBe("required");
    expect(convert(null)).toEqual({ value: null });
  });

  it.each(["#N/A", "#REF!", "#DIV/0!", "#NAME?"])("refuses %s", (raw) => {
    expect(convert(raw).problem).toBe("cell");
  });
});
