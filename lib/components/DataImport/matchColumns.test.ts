import { describe, expect, it } from "vitest";
import type { DataImportField } from "./DataImport";
import { columnsOf, detectMapping, mapColumns } from "./matchColumns";
import type { RawCell } from "./readTables";

const fields: DataImportField[] = [
  { key: "code", label: "Matricola", aliases: ["Codice dipendente"] },
  { key: "taxCode", label: "Codice fiscale" },
  { key: "hireDate", label: "Data assunzione", type: "date" },
  { key: "hours", label: "Banca ore", type: "number" },
];

describe("detectMapping", () => {
  it("finds the header under the titles and matches names, keys and aliases", () => {
    const rows = [
      ["Residui al 31/10/2026", null, null, null],
      [null, null, null, null],
      ["BANCA ORE", "codice dipendente", "Note", "hire_date"],
      [12, "0042", "ok", "2020-01-31"],
    ];
    expect(detectMapping(rows, fields)).toMatchObject({
      headerRow: 2,
      columns: { hours: 0, code: 1, hireDate: 3 },
      guessed: [],
    });
  });

  it.each([
    ["Cod. Fisc.", "taxCode"],
    ["Matricla", "code"],
    ["Banca ore residua", "hours"],
    ["Ora Banca", "hours"],
    ["Assunzioni data", "hireDate"],
  ])("marks %s as a guess", (header, key) => {
    const { columns, guessed } = detectMapping([[header], ["x"]], fields);
    expect(columns).toEqual({ [key]: 0 });
    expect(guessed).toEqual([key]);
  });

  it("prefers the exact name and uses a column once", () => {
    const { columns, guessed } = detectMapping(
      [
        ["Data", "Data assunzione"],
        ["a", "b"],
      ],
      fields,
    );
    expect(columns).toEqual({ hireDate: 1 });
    expect(guessed).toEqual([]);
  });

  it("marks as a guess one of two columns with the same name", () => {
    expect(
      detectMapping([["Matricola", "Banca ore", "Banca ore"]], fields),
    ).toMatchObject({ columns: { code: 0, hours: 1 }, guessed: ["hours"] });
  });

  it("takes a first row of data as a table without header", () => {
    expect(
      detectMapping(
        [
          ["Anna", 12],
          ["Luca", 3],
        ],
        fields,
      ),
    ).toMatchObject({
      headerRow: -1,
      columns: {},
      score: 0,
    });
  });

  it("takes the first row as header when nothing is recognised", () => {
    const rows = [[null], ["Foo", "Bar"], ["a", "b"]];
    expect(detectMapping(rows, fields).headerRow).toBe(1);
  });
});

describe("fields with options", () => {
  const contract: DataImportField = {
    key: "contract",
    label: "Contratto",
    type: "choice",
    options: [{ value: "FULL", label: "Pieno" }, { value: "PART" }],
  };
  const rows = [
    ["Matricola", "Rapporto", "Altro", "Vuota"],
    ["1", "pieno", "x", "-"],
    ["2", null, "pieno", "-"],
    ["3", "PART", null, "-"],
  ];

  it("are recognised by their values, for the person to check", () => {
    expect(detectMapping(rows, [...fields, contract])).toMatchObject({
      columns: { code: 0, contract: 1 },
      guessed: ["contract"],
    });
  });

  it("are left to the person when two columns or two fields could match", () => {
    const twice = rows.map(([code, kind]) => [code, kind, kind]);
    expect(detectMapping(twice, [...fields, contract]).columns).toEqual({
      code: 0,
    });
    const previous = { ...contract, key: "previous", label: "Precedente" };
    expect(
      detectMapping(rows, [...fields, contract, previous]).columns,
    ).toEqual({ code: 0 });
  });
});

describe("mapColumns", () => {
  it("matches on the chosen row, and nothing without one", () => {
    const rows = [["x"], ["Matricola"]];
    expect(mapColumns(rows, fields, 1).columns).toEqual({ code: 0 });
    expect(mapColumns(rows, fields, -1).columns).toEqual({});
  });
});

describe("columnsOf", () => {
  it("gives the letters and the width of the columns that hold something", () => {
    const rows = [
      ["A long title above the data", null, null, null],
      ["Ore", "Nome", null, null],
      [1, "Anna Russo", null, "x"],
    ];
    expect(columnsOf(rows, 1)).toEqual([
      { index: 0, letters: "A", length: 3 },
      { index: 1, letters: "B", length: 10 },
      { index: 3, letters: "D", length: 1 },
    ]);
  });

  it("goes through a huge sheet that is almost empty", () => {
    const lastColumn = 16_383;
    const rows: RawCell[][] = Array.from({ length: 100_000 }, () => []);
    rows[0] = ["Matricola", "Rapporto"];
    rows[1] = ["1", "FULL"];
    rows[99_999] = Array.from({ length: lastColumn + 1 }, (_, column) =>
      column === lastColumn ? "x" : null,
    );
    const contract: DataImportField = {
      key: "contract",
      label: "Contratto",
      type: "choice",
      options: [{ value: "FULL" }],
    };
    expect(columnsOf(rows, 0).map(({ letters }) => letters)).toEqual([
      "A",
      "B",
      "XFD",
    ]);
    expect(detectMapping(rows, [...fields, contract]).columns).toEqual({
      code: 0,
      contract: 1,
    });
  });

  it("goes past the letter Z", () => {
    const row = Array.from({ length: 28 }, () => "x");
    expect(columnsOf([row], -1)[27].letters).toBe("AB");
  });
});
