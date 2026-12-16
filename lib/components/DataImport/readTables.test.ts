import { utils, write, type BookType, type WorkSheet } from "@e965/xlsx";
import { describe, expect, it } from "vitest";
import { ReadError, readTables, type RawCell } from "./readTables";

const MAX_ROWS = 100;

const read = async (content: BlobPart, name = "file") =>
  readTables(new File([content], name), MAX_ROWS);

const readRows = async (content: BlobPart) => (await read(content))[0].rows;

const problemOf = async (content: BlobPart) => {
  const error = await read(content).catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(ReadError);
  return (error as ReadError).problem;
};

const workbook = (sheets: Record<string, WorkSheet>, bookType: BookType) => {
  const book = utils.book_new();
  for (const [name, sheet] of Object.entries(sheets)) {
    utils.book_append_sheet(book, sheet, name);
  }
  return write(book, { type: "array", bookType }) as ArrayBuffer;
};

const sheetOf = (rows: RawCell[][]) => utils.aoa_to_sheet(rows);

describe("readTables, text files", () => {
  it.each([
    ["semicolons", "Name;Hours\nAnna Russo;8,5\nLuca Verdi;7,25"],
    ["commas", 'Name,Hours\nAnna Russo,"8,5"\nLuca Verdi,"7,25"'],
    ["tabs", "Name\tHours\r\nAnna Russo\t8,5\r\nLuca Verdi\t7,25\r\n"],
    ["pipes", "Name | Hours\n-----|-----\nAnna Russo | 8,5\nLuca Verdi | 7,25"],
    [
      "aligned spaces",
      "Name          Hours\n-------------------\nAnna Russo    8,5\nLuca Verdi    7,25",
    ],
    [
      "a declared delimiter",
      "sep=#\nName#Hours\nAnna Russo#8,5\nLuca Verdi#7,25",
    ],
  ])("splits %s", async (_, content) => {
    const rows = (await readRows(content)).filter((row) => row.some(Boolean));
    expect(rows).toEqual([
      ["Name", "Hours"],
      ["Anna Russo", "8,5"],
      ["Luca Verdi", "7,25"],
    ]);
  });

  it("keeps an empty cell in its place in aligned text", async () => {
    const rows = await readRows(
      "Name          City      Hours\nAnna Russo              8\nLuca Verdi    Roma      7",
    );
    expect(rows[1]).toEqual(["Anna Russo", null, "8"]);
  });

  it("reads quoted cells with delimiters, quotes and new lines inside", async () => {
    expect(await readRows('a;b\n"one; ""two""\nthree";4')).toEqual([
      ["a", "b"],
      ['one; "two"\nthree', "4"],
    ]);
  });

  it("reads one value per line", async () => {
    expect(await readRows("Anna Russo\nLuca Verdi")).toEqual([
      ["Anna Russo"],
      ["Luca Verdi"],
    ]);
  });

  it("reads the encodings that Excel writes", async () => {
    const text = "Città;Età\nForlì;3";
    const expected = [
      ["Città", "Età"],
      ["Forlì", "3"],
    ];
    const windows = Uint8Array.from(text, (char) => char.charCodeAt(0));
    const utf16 = new Uint8Array(
      Uint16Array.from(`\uFEFF${text}`, (char) => char.charCodeAt(0)).buffer,
    );
    expect(await readRows(`\uFEFF${text}`)).toEqual(expected);
    expect(await readRows(windows)).toEqual(expected);
    expect(await readRows(utf16)).toEqual(expected);
  });

  it("keeps the empty rows, so that an index is a line number", async () => {
    const rows = await readRows("a;b\n\n1;2");
    expect(rows[2]).toEqual(["1", "2"]);
  });
});

describe("readTables, spreadsheets", () => {
  it.each<BookType>(["xlsx", "xlsm", "xlsb", "xls", "ods"])(
    "reads the sheets of a %s file",
    async (bookType) => {
      const tables = await read(
        workbook(
          {
            May: sheetOf([
              ["Name", "Hours"],
              ["Anna", 8.5],
            ]),
            June: sheetOf([
              ["Name", "Hours"],
              ["Luca", 7],
            ]),
            Empty: sheetOf([]),
          },
          bookType,
        ),
      );
      expect(tables).toEqual([
        {
          name: "May",
          rows: [
            ["Name", "Hours"],
            ["Anna", 8.5],
          ],
        },
        {
          name: "June",
          rows: [
            ["Name", "Hours"],
            ["Luca", 7],
          ],
        },
      ]);
    },
  );

  it("reads dates, times, durations, percentages and codes as they are shown", async () => {
    const sheet: WorkSheet = {
      "!ref": "A1:H1",
      A1: { t: "n", v: 46326, z: "dd/mm/yyyy" },
      B1: { t: "n", v: 46326.75, z: "dd/mm/yyyy hh:mm" },
      C1: { t: "n", v: 1.5, z: "[h]:mm" },
      D1: { t: "n", v: 0.354166666666667, z: "hh:mm" },
      E1: { t: "n", v: 0.5, z: "0%" },
      F1: { t: "n", v: 42, z: "00000" },
      G1: { t: "n", v: 0.1 + 0.2 },
      H1: { t: "b", v: false },
    };
    const [{ rows }] = await read(workbook({ Data: sheet }, "xlsx"));
    expect(rows).toEqual([
      [
        "2026-10-31",
        "2026-10-31 18:00",
        "36:00",
        "08:30",
        50,
        "00042",
        0.3,
        false,
      ],
    ]);
  });

  it("gives a cell merged over several rows to each of them", async () => {
    const sheet = sheetOf([
      ["Team", "Name"],
      ["Web", "Anna"],
      [null, "Luca"],
    ]);
    sheet["!merges"] = [{ s: { r: 1, c: 0 }, e: { r: 2, c: 0 } }];
    const [{ rows }] = await read(workbook({ Data: sheet }, "xlsx"));
    expect(rows[2]).toEqual(["Web", "Luca"]);
  });

  it.each(["xlsx", "xls", "ods"] as const)(
    "reads the rows after a long gap in a .%s file",
    async (bookType) => {
      const sheet = sheetOf([["code"], [1]]);
      utils.sheet_add_aoa(sheet, [[2]], { origin: "A1000" });
      const rows = await readRows(workbook({ Sheet: sheet }, bookType));
      expect(rows).toHaveLength(1000);
      expect(rows[999]).toEqual([2]);
    },
  );

  it("leaves hidden sheets out", async () => {
    const book = utils.book_new();
    utils.book_append_sheet(book, sheetOf([["shown"]]), "Shown");
    utils.book_append_sheet(book, sheetOf([["hidden"]]), "Hidden");
    utils.book_set_sheet_visibility(book, "Hidden", 1);
    const tables = await read(write(book, { type: "array" }) as ArrayBuffer);
    expect(tables.map(({ name }) => name)).toEqual(["Shown"]);
  });

  it("reads an HTML table saved as .xls, without converting its numbers", async () => {
    const rows = await readRows(
      "<html><table><tr><td>Name</td><td>Cost</td></tr><tr><td>Anna</td><td>1.234,50</td></tr></table></html>",
    );
    expect(rows).toEqual([
      ["Name", "Cost"],
      ["Anna", "1.234,50"],
    ]);
  });
});

describe("readTables, files it refuses", () => {
  it.each([
    ["a PDF", "%PDF-1.7\n1 0 obj", "unsupported"],
    ["an image", new Uint8Array([0x89, 0x50, 0, 0, 1]), "unsupported"],
    ["a broken workbook", new Uint8Array([0x50, 0x4b, 3, 4, 9]), "unsupported"],
    ["a web page without tables", "<html><p>Sign in</p></html>", "unsupported"],
    ["a quote never closed", 'a;b\n"one;2\nthree;4', "quotes"],
    ["an empty file", " \n ", "empty"],
    ["too many rows", "a;b\n".repeat(MAX_ROWS + 2), "tooManyRows"],
  ])("refuses %s", async (_, content, problem) => {
    expect(await problemOf(content)).toBe(problem);
  });

  it("refuses a small workbook that unpacks into a huge one, before reading it", async () => {
    const content = workbook({ Sheet: sheetOf([["code"], [1]]) }, "xlsx");
    const view = new DataView(content);
    let entry = 0;
    while (view.getUint32(entry, true) !== 0x02014b50) entry++;
    // Without its files the workbook can't be read.
    new Uint8Array(content, 4, entry - 4).fill(0);
    expect(await problemOf(content)).toBe("unsupported");
    view.setUint32(entry + 24, 101 * 1024 * 1024, true);
    expect(await problemOf(content)).toBe("tooManyRows");
  });

  it("refuses a file over the size limit without reading it", async () => {
    const file = new File(["a"], "big.csv");
    Object.defineProperty(file, "size", { value: 21 * 1024 * 1024 });
    await expect(readTables(file, MAX_ROWS)).rejects.toMatchObject({
      problem: "tooLarge",
    });
  });
});
