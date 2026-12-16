import { utils, write } from "@e965/xlsx";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DataImport,
  type DataImportField,
  type DataImportProps,
} from "./DataImport";

const fields: DataImportField[] = [
  { key: "code", label: "Code", required: true },
  { key: "name", label: "Name", required: true, aliases: ["Full name"] },
  { key: "hours", label: "Hours", type: "number" },
  {
    key: "contract",
    label: "Contract",
    type: "choice",
    options: [
      { value: "FULL", label: "Full time" },
      { value: "PART", label: "Part time" },
    ],
  },
];

const onImport = vi.fn<DataImportProps["onImport"]>();

const renderImport = (props: Partial<DataImportProps> = {}) =>
  render(
    <DataImport fields={fields} onImport={onImport} lang="en" {...props} />,
  );

const csv = (name: string, content: string) => new File([content], name);

const xlsx = (name: string, rows: (string | number)[][]) => {
  const book = utils.book_new();
  utils.book_append_sheet(book, utils.aoa_to_sheet(rows), "Sheet");
  return new File([write(book, { type: "array" }) as ArrayBuffer], name);
};

const correct = (name: string, value: string) => {
  const cell = screen.getByRole("textbox", { name });
  fireEvent.change(cell, { target: { value } });
  fireEvent.blur(cell);
};

const addFiles = (...files: File[]) =>
  fireEvent.change(screen.getByTestId("data-import-input"), {
    target: { files },
  });

const choose = (name: string | RegExp, option: string) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name }), { key: "Enter" });
  fireEvent.keyDown(screen.getByRole("option", { name: option }), {
    key: "Enter",
  });
};

const importButton = (name: string | RegExp) =>
  screen.findByRole("button", { name });

const confirmImport = async (name: string) => {
  fireEvent.click(await importButton(name));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", { name }),
  );
};

const chooseInMenu = (row: string | RegExp, item: string) => {
  fireEvent.keyDown(screen.getByRole("button", { name: row }), {
    key: "Enter",
  });
  fireEvent.click(screen.getByRole("menuitem", { name: item }));
};

const required = () => screen.getByText("Required data").parentElement;

const importedValues = () =>
  onImport.mock.lastCall?.[0].map(({ values }) => values);

describe("DataImport", () => {
  beforeEach(() => {
    onImport.mockReset();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the rows of several files and imports them together", async () => {
    renderImport();
    const book = utils.book_new();
    utils.book_append_sheet(
      book,
      utils.aoa_to_sheet([
        ["Full name", "Code", "Hours"],
        ["Luca Verdi", "2", 7.5],
      ]),
      "June",
    );
    addFiles(
      csv("may.txt", "Code\tName\tHours\n1\tAnna Russo\t8.5"),
      new File([write(book, { type: "array" }) as ArrayBuffer], "june.xlsx"),
    );

    await confirmImport("Import 2 rows");

    expect(await screen.findByText("2 rows imported.")).toBeInTheDocument();
    expect(onImport.mock.calls[0][0]).toEqual([
      {
        id: expect.any(String) as string,
        file: "may.txt",
        sheet: "",
        line: 2,
        values: { code: "1", name: "Anna Russo", hours: 8.5, contract: null },
      },
      {
        id: expect.any(String) as string,
        file: "june.xlsx",
        sheet: "June",
        line: 2,
        values: { code: "2", name: "Luca Verdi", hours: 7.5, contract: null },
      },
    ]);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("takes dropped files, and the same file only once", async () => {
    renderImport();
    const file = csv("a.csv", "Code;Name\n1;Anna");
    const dataTransfer = { files: [file] };
    fireEvent.drop(screen.getByRole("group"), { dataTransfer });
    await importButton("Import 1 row");
    fireEvent.drop(screen.getByRole("group"), { dataTransfer });
    expect(screen.getAllByRole("button", { name: "a.csv" })).toHaveLength(1);
  });

  it("says which data it needs before a file is added", () => {
    renderImport();
    expect(required()).toHaveTextContent("Required dataCodeName");
    expect(screen.getByText("Optional data").parentElement).toHaveTextContent(
      "Optional dataHoursnumberContractFull time, Part time",
    );
  });

  it("asks for a required column, once for files with the same header", async () => {
    renderImport();
    addFiles(
      csv("a.csv", "Code;Who\n1;Anna"),
      csv("b.csv", "Code;Who\n2;Luca"),
    );
    expect(
      await screen.findByText("In a.csv, choose the column for: Name"),
    ).toBeInTheDocument();
    expect(await importButton("Import 0 rows")).toBeDisabled();
    expect(required()).toHaveTextContent("Codecolumn ANamechoose its column");

    choose("Column B", "Name");

    expect(required()).toHaveTextContent("Codecolumn ANamecolumn B");
    expect(await importButton("Import 2 rows")).toBeEnabled();
  });

  it("asks for the columns of each file without a header, and shows them apart", async () => {
    renderImport();
    addFiles(csv("a.csv", "1;Anna\n2;Eva"), csv("b.csv", "Luca;3"));
    await importButton("Import 0 rows");
    choose("Column A", "Code");
    choose("Column B", "Name");
    expect(
      screen.getByText("In b.csv, choose the column for: Code, Name"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    choose("Column A", "Code");
    choose("Column B", "Name");
    fireEvent.click(await importButton("Import 3 rows"));
    expect(screen.getByRole("dialog")).toHaveTextContent(
      /a\.csv.*1.*b\.csv.*Luca/,
    );
    expect(screen.getByRole("dialog")).not.toHaveTextContent("a.csv · b.csv");
  });

  it("brings to the file that misses a column", async () => {
    renderImport();
    addFiles(csv("a.csv", "Code;Name\n1;Anna"), csv("b.csv", "Code\n2"));
    fireEvent.click(await screen.findByRole("button", { name: "Show" }));
    expect(screen.getByRole("button", { name: "b.csv" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("table", { name: "b.csv" })).toBeInTheDocument();
  });

  it("asks to check a column whose name is only similar", async () => {
    renderImport();
    addFiles(csv("a.csv", "Code;Name of employee\n1;Anna"));
    await importButton("Import 1 row");
    expect(required()).toHaveTextContent("Namecolumn B, check it");
  });

  it("moves a field to another column, or stops importing it", async () => {
    renderImport();
    addFiles(csv("a.csv", "Code;Name;Hours;Notes\n1;Anna;8;5"));
    await importButton("Import 1 row");
    choose("Column D", "Hours (now in C)");
    expect(
      screen.getByRole("combobox", { name: "Column C" }),
    ).toHaveTextContent("Not imported");
    choose("Column B", "Not imported");
    expect(await importButton("Import 0 rows")).toBeDisabled();
    choose("Column B", "Name");
    await confirmImport("Import 1 row");
    await screen.findByText("1 row imported.");
    expect(importedValues()).toEqual([
      { code: "1", name: "Anna", hours: 5, contract: null },
    ]);
  });

  it("leaves a correction on its column when the field moves to another one", async () => {
    renderImport();
    addFiles(csv("a.csv", "Code;Name;Hours;Notes\n1;Anna;many;5"));
    await importButton("Import 0 rows");
    correct("Hours, row 2", "7");
    choose("Column D", "Hours (now in C)");
    await confirmImport("Import 1 row");
    await screen.findByText("1 row imported.");
    expect(importedValues()?.map(({ hours }) => hours)).toEqual([5]);
  });

  it("takes the column names from the row the person clicks", async () => {
    renderImport();
    addFiles(csv("a.csv", "Code;Name\nCode;Name\n1;Anna"));
    await importButton("Import 2 rows");
    chooseInMenu("Row 2", "The column names are here");
    expect(await importButton("Import 1 row")).toBeInTheDocument();
    chooseInMenu("Row 2", "There are no column names");
    expect(await importButton("Import 3 rows")).toBeInTheDocument();
  });

  it("picks the sheet that fits and lets the person add the others", async () => {
    renderImport();
    const book = utils.book_new();
    const sheet = (rows: string[][]) => utils.aoa_to_sheet(rows);
    utils.book_append_sheet(book, sheet([["Read me"]]), "Info");
    utils.book_append_sheet(
      book,
      sheet([
        ["Code", "Name"],
        ["1", "Anna"],
      ]),
      "May",
    );
    utils.book_append_sheet(
      book,
      sheet([
        ["Code", "Name"],
        ["2", "Luca"],
      ]),
      "June",
    );
    addFiles(
      new File([write(book, { type: "array" }) as ArrayBuffer], "a.xlsx"),
    );

    expect(await importButton("Import 1 row")).toBeEnabled();
    expect(screen.getByRole("table", { name: "a.xlsx, May" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "June" }));
    expect(screen.getByRole("table", { name: "a.xlsx, June" })).toBeVisible();
    expect(await importButton("Import 1 row")).toBeEnabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "Import June" }));
    expect(await importButton("Import 2 rows")).toBeEnabled();
  });

  it("leaves out the rows to fix, then imports them once corrected", async () => {
    renderImport();
    addFiles(csv("a.csv", "Code;Name;Hours\n1;Anna;8\n2;Luca;many\n3;;4"));
    expect(
      await screen.findByText(
        "2 rows have problems and won't be imported until you fix them.",
      ),
    ).toBeInTheDocument();

    await confirmImport("Import 1 row");
    expect(await screen.findByText("1 row imported.")).toBeInTheDocument();
    expect(importedValues()).toEqual([
      { code: "1", name: "Anna", hours: 8, contract: null },
    ]);

    const hours = screen.getByRole("textbox", { name: "Hours, row 3" });
    expect(hours).toHaveAccessibleDescription("Not a number");
    fireEvent.change(hours, { target: { value: "7.5" } });
    fireEvent.keyDown(hours, { key: "Enter" });
    const name = screen.getByRole("textbox", { name: "Name, row 4" });
    fireEvent.change(name, { target: { value: "Marco" } });
    fireEvent.blur(name);

    await confirmImport("Import 2 rows");
    expect(await screen.findByText("2 rows imported.")).toBeInTheDocument();
    expect(importedValues()).toEqual([
      { code: "2", name: "Luca", hours: 7.5, contract: null },
      { code: "3", name: "Marco", hours: 4, contract: null },
    ]);
  });

  it("corrects an unknown option on every row that has it", async () => {
    renderImport();
    addFiles(csv("a.csv", "Code;Name;Contract\n1;A;FT\n2;B;Part time\n3;C;FT"));
    await importButton("Import 1 row");
    choose("Contract, row 2", "Full time");
    await confirmImport("Import 3 rows");
    await screen.findByText("3 rows imported.");
    expect(importedValues()?.map(({ contract }) => contract)).toEqual([
      "FULL",
      "PART",
      "FULL",
    ]);
  });

  it("writes a number to correct the way it reads the correction", async () => {
    const limited = fields.map((field) => ({
      ...field,
      validate: (value: unknown) => (value === 1.234 ? "Not this" : undefined),
    }));
    renderImport({ fields: limited, lang: "it" });
    addFiles(
      xlsx("a.xlsx", [
        ["Code", "Name", "Hours"],
        ["1", "Anna", 1.234],
      ]),
    );
    await importButton("Importa 0 righe");
    const hours = screen.getByRole("textbox", { name: "Hours, riga 2" });
    expect(hours).toHaveValue("1,234");
    fireEvent.change(hours, { target: { value: "1,235" } });
    fireEvent.blur(hours);
    await confirmImport("Importa 1 riga");
    await waitFor(() => expect(importedValues()?.[0].hours).toBe(1.235));
  });

  it("reads a correction as the person writes, and shows how it was read", async () => {
    renderImport({
      fields: [...fields, { key: "day", label: "Day", type: "date" }],
    });
    // The file writes the month first.
    addFiles(csv("a.csv", "Code;Name;Day\n1;Anna;10/31/2026\n2;Luca;soon"));
    await importButton("Import 1 row");
    expect(screen.getByRole("cell", { name: "31/10/2026" })).toBeVisible();
    correct("Day, row 3", "5.3.26");
    expect(screen.getByRole("textbox", { name: "Day, row 3" })).toHaveValue(
      "05/03/2026",
    );
    await confirmImport("Import 2 rows");
    await screen.findByText("2 rows imported.");
    expect(importedValues()?.map(({ day }) => day)).toEqual([
      "2026-10-31",
      "2026-03-05",
    ]);
  });

  it("keeps on its row the correction of an option the app refused", async () => {
    onImport.mockImplementationOnce((rows) => [
      { rowId: rows[0].id, field: "contract", message: "Not for Anna" },
    ]);
    renderImport();
    addFiles(csv("a.csv", "Code;Name;Contract\n1;Anna;FT\n2;Luca;FT"));
    await importButton("Import 0 rows");
    choose("Contract, row 2", "Full time");
    await confirmImport("Import 2 rows");
    expect(await screen.findByText("Not for Anna")).toBeInTheDocument();
    const contractOf = (row: number) =>
      screen.getByRole("combobox", { name: `Contract, row ${row}` });
    choose("Contract, row 2", "Part time");
    expect(contractOf(2)).toHaveTextContent("Part time");
    expect(contractOf(3)).toHaveTextContent("Full time");
    choose("Contract, row 2", "Full time");
    expect(contractOf(2)).toHaveTextContent("Full time");
  });

  it("says what is wrong with an option to who can't see it", async () => {
    renderImport();
    addFiles(csv("a.csv", "Code;Name;Contract\n1;Anna;FT"));
    await importButton("Import 0 rows");
    const contract = screen.getByRole("combobox", { name: "Contract, row 2" });
    expect(contract).toBeInvalid();
    expect(contract).toHaveAccessibleDescription(/.+/);
    choose("Contract, row 2", "Full time");
    expect(contract).toBeValid();
  });

  it("lets the person change a correction", async () => {
    renderImport();
    addFiles(csv("a.csv", "Code;Name;Hours;Contract\n1;A;many;FT\n2;B;1;FT"));
    await importButton("Import 0 rows");
    const hours = screen.getByRole("textbox", { name: "Hours, row 2" });
    fireEvent.change(hours, { target: { value: "70" } });
    fireEvent.keyDown(hours, { key: "Enter" });
    choose("Contract, row 2", "Full time");

    expect(hours).toBeInTheDocument();
    expect(hours).toBeValid();
    fireEvent.change(hours, { target: { value: "7" } });
    fireEvent.blur(hours);
    choose("Contract, row 3", "Part time");
    await confirmImport("Import 2 rows");
    await screen.findByText("2 rows imported.");
    expect(importedValues()).toEqual([
      { code: "1", name: "A", hours: 7, contract: "PART" },
      { code: "2", name: "B", hours: 1, contract: "PART" },
    ]);
  });

  it("keeps only the files that still have rows to fix", async () => {
    renderImport();
    addFiles(
      csv("a.csv", "Code;Name\n1;Anna"),
      csv("b.csv", "Code;Name\n2;\n3;Luca"),
    );
    await confirmImport("Import 2 rows");
    await screen.findByText("2 rows imported.");
    expect(
      screen.queryByRole("button", { name: "a.csv" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "b.csv" })).toBeInTheDocument();
  });

  it("leaves out the rows without a tick, one, many or all", async () => {
    renderImport();
    addFiles(csv("a.csv", "Code;Name\n1;A\n2;B\n3;C\n4;D"));
    await importButton("Import 4 rows");
    const tick = (name: string, init = {}) =>
      fireEvent.click(screen.getByRole("checkbox", { name }), init);

    tick("Import row 2");
    expect(await importButton("Import 3 rows")).toBeEnabled();
    expect(screen.getByText("1 row left out")).toBeInTheDocument();
    tick("Import row 4", { shiftKey: true });
    expect(await importButton("Import 1 row")).toBeEnabled();
    tick("Import all rows");
    expect(await importButton("Import 4 rows")).toBeEnabled();
    tick("Import all rows");
    expect(await importButton("Import 0 rows")).toBeDisabled();
    tick("Import row 3");
    await confirmImport("Import 1 row");
    await screen.findByText("1 row imported.");
    expect(importedValues()?.map(({ code }) => code)).toEqual(["2"]);
  });

  it("saves only after the person confirms where each field is read from", async () => {
    renderImport();
    addFiles(
      csv("a.csv", "Codes;Name;Kind\n1;Anna;Part time\n2;;Full time"),
      csv("b.csv", "Codes;Name;Kind\n3;Luca;Full time"),
      csv("c.csv", "Name;Code\nEva;4"),
    );
    fireEvent.click(await importButton("Import 3 rows"));
    const dialog = screen.getByRole("dialog", { name: "Import 3 rows?" });
    expect(onImport).not.toHaveBeenCalled();
    expect(dialog).toHaveTextContent("a.csv · b.csv");
    expect(
      within(dialog)
        .getAllByRole("row")
        .map(({ textContent }) => textContent),
    ).toEqual([
      "FieldColumn in the fileExample",
      "CodeCodes column A, check it1",
      "NameName column BAnna",
      "ContractKind column C, check itPart time",
      "FieldColumn in the fileExample",
      "CodeCode column B4",
      "NameName column AEva",
    ]);
    expect(dialog).toHaveTextContent("Not in the file: Hours, Contract.");
    expect(dialog).toHaveTextContent("1 row has a problem");

    // A file dropped now would be saved without being seen.
    addFiles(csv("d.csv", "Code;Name\n5;Ugo"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Go back" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onImport).not.toHaveBeenCalled();
    await confirmImport("Import 3 rows");
    await screen.findByText("3 rows imported.");
  });

  it("leaves out a total at the bottom on its own", async () => {
    renderImport();
    addFiles(csv("a.csv", "Code;Name;Hours\n1;Anna;8\nTotal;;8"));
    expect(await importButton("Import 1 row")).toBeEnabled();
    expect(
      screen.getByRole("checkbox", { name: "Import row 3" }),
    ).not.toBeChecked();
  });

  it("reports a repeated value, until one of the two rows is left out", async () => {
    const [code, ...others] = fields;
    renderImport({ fields: [{ ...code, unique: true }, ...others] });
    addFiles(
      csv("a.csv", "Code;Name\nx1;Anna\nX1;Luca"),
      csv("b.csv", "Code;Name\nx1;Marco"),
    );
    await importButton("Import 1 row");
    expect(
      screen.getByRole("textbox", { name: "Code, row 3" }),
    ).toHaveAccessibleDescription("Already on row 2");
    fireEvent.click(screen.getByRole("button", { name: "b.csv" }));
    expect(
      screen.getByRole("textbox", { name: "Code, row 2" }),
    ).toHaveAccessibleDescription("Already on row 2 of a.csv");
    fireEvent.click(screen.getByRole("checkbox", { name: "Import row 2" }));
    fireEvent.click(screen.getByRole("button", { name: "a.csv" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Import row 2" }));
    await confirmImport("Import 1 row");
    await screen.findByText("1 row imported.");
    expect(importedValues()?.map(({ name }) => name)).toEqual(["Luca"]);
  });

  it("reports a value already imported from a file that is gone", async () => {
    const [code, ...others] = fields;
    renderImport({ fields: [{ ...code, unique: true }, ...others] });
    addFiles(
      csv("a.csv", "Code;Name\n1;Anna"),
      csv("b.csv", "Code;Name\n1;Luca"),
    );
    await confirmImport("Import 1 row");
    await screen.findByText("1 row imported.");
    expect(
      screen.queryByRole("button", { name: "a.csv" }),
    ).not.toBeInTheDocument();
    expect(await importButton("Import 0 rows")).toBeDisabled();
    expect(
      screen.getByRole("textbox", { name: "Code, row 2" }),
    ).toHaveAccessibleDescription("Already on row 2 of a.csv");
  });

  it("stays on the last cell corrected when Enter finds nothing else to fix", async () => {
    renderImport();
    addFiles(csv("a.csv", "Code;Name;Hours\n1;Anna;many"));
    await importButton("Import 0 rows");
    const cell = screen.getByRole("textbox", { name: "Hours, row 2" });
    fireEvent.change(cell, { target: { value: "8" } });
    fireEvent.keyDown(cell, { key: "Enter" });
    expect(await importButton("Import 1 row")).toBeEnabled();
    fireEvent.keyDown(cell, { key: "Enter" });
    expect(cell).toHaveValue("8");
  });

  it("takes pasted cells once, and only when it can add them", async () => {
    renderImport();
    const { unmount } = renderImport();
    const paste = () =>
      fireEvent.paste(document, {
        clipboardData: { getData: () => "Code\tName\n1\tAnna" },
      });
    expect(paste()).toBe(false);
    expect(
      screen.getAllByRole("button", { name: "Pasted cells" }),
    ).toHaveLength(1);
    unmount();
    addFiles(csv("a.csv", "Code;Name\n2;Luca"));
    fireEvent.click(await importButton(/^Import \d rows?$/));
    expect(paste()).toBe(true);
  });

  it("takes cells pasted from a spreadsheet, not text pasted in a field", async () => {
    renderImport();
    const paste = (target: Document | Element, content: string) =>
      fireEvent.paste(target, { clipboardData: { getData: () => content } });
    paste(document, "just a word");
    expect(screen.queryByText("Pasted cells")).not.toBeInTheDocument();
    paste(document, "Code\tName\tHours\n1\tAnna\tmany");
    await importButton("Import 0 rows");
    paste(screen.getByRole("textbox", { name: "Hours, row 2" }), "1\t2");
    expect(
      screen.getAllByRole("button", { name: "Pasted cells" }),
    ).toHaveLength(1);
  });

  it("applies the check of the field", async () => {
    renderImport({
      fields: [
        {
          key: "code",
          label: "Code",
          validate: (value) =>
            String(value).length === 2 ? undefined : "Two characters",
        },
      ],
    });
    addFiles(csv("a.csv", "Code\n01\n2"));
    expect(await screen.findByText("Two characters")).toBeInTheDocument();
    expect(await importButton("Import 1 row")).toBeEnabled();
  });

  it("shows what the app refuses and keeps every row", async () => {
    onImport.mockImplementationOnce((rows) => [
      { rowId: rows[0].id, field: "code", message: "Already used" },
      { rowId: rows[1].id, message: "Not your team" },
    ]);
    renderImport();
    addFiles(csv("a.csv", "Code;Name\n1;Anna\n2;Luca\n3;Marco"));
    await confirmImport("Import 3 rows");

    expect(await screen.findByText("Already used")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Row 3: Not your team" }),
    ).toBeInTheDocument();
    const code = screen.getByRole("textbox", { name: "Code, row 2" });
    fireEvent.change(code, { target: { value: "9" } });
    fireEvent.blur(code);
    await confirmImport("Import 2 rows");
    await screen.findByText("2 rows imported.");
    expect(importedValues()?.map(({ code }) => code)).toEqual(["9", "3"]);
  });

  it("keeps to correct the rows refused at every attempt", async () => {
    const refuse = (index: number, message: string) =>
      onImport.mockImplementationOnce((rows) => [
        { rowId: rows[index].id, field: "code", message },
      ]);
    refuse(0, "Already used");
    renderImport();
    addFiles(csv("a.csv", "Code;Name\n1;Anna\n2;Luca\n3;Marco"));
    await confirmImport("Import 3 rows");
    refuse(0, "Not valid");
    await confirmImport("Import 2 rows");
    expect(await screen.findByText("Not valid")).toBeInTheDocument();
    expect(screen.getByText("Already used")).toBeInTheDocument();
    expect(await importButton("Import 1 row")).toBeEnabled();
  });

  it("saves once when the person confirms with a double click", async () => {
    // The dialog stays on the page while it fades out.
    const styles = window.getComputedStyle;
    vi.spyOn(window, "getComputedStyle").mockImplementation((element) => {
      const state = element.getAttribute("data-state");
      return Object.assign(styles(element), { animationName: `fade-${state}` });
    });
    onImport.mockReturnValue(new Promise(() => undefined));
    renderImport();
    addFiles(csv("a.csv", "Code;Name\n1;Anna"));
    fireEvent.click(await importButton("Import 1 row"));
    const confirm = within(screen.getByRole("dialog")).getByRole("button", {
      name: "Import 1 row",
    });
    fireEvent.click(confirm);
    expect(confirm).toBeInTheDocument();
    fireEvent.click(confirm);
    expect(onImport).toHaveBeenCalledOnce();
  });

  it("keeps the rows when saving fails, and locks while it saves", async () => {
    let fail!: (reason: Error) => void;
    onImport.mockImplementationOnce(
      () => new Promise((_, reject) => (fail = reject)),
    );
    renderImport();
    addFiles(csv("a.csv", "Code;Name\n1;Anna"));
    await confirmImport("Import 1 row");
    expect(await importButton("Importing…")).toBeDisabled();
    expect(screen.getByRole("group")).toBeDisabled();
    fail(new Error("offline"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The import didn't work. Try again.",
    );
    expect(await importButton("Import 1 row")).toBeEnabled();
  });

  it("waits for every file to be read before importing", async () => {
    renderImport();
    const slow = csv("slow.csv", "Code;Name\n2;Luca");
    const content = await slow.arrayBuffer();
    let finish: () => void = () => undefined;
    slow.arrayBuffer = () =>
      new Promise((resolve) => (finish = () => resolve(content)));
    addFiles(csv("a.csv", "Code;Name\n1;Anna"), slow);
    expect(await importButton("Import 1 row")).toBeDisabled();
    finish();
    expect(await importButton("Import 2 rows")).toBeEnabled();
  });

  it("still shows a date that is not valid on a row left out", async () => {
    renderImport({
      fields: [...fields, { key: "day", label: "Day", type: "date" }],
    });
    addFiles(csv("a.csv", "Code;Name;Day\n1;Anna;31/02/2026"));
    await importButton("Import 0 rows");
    fireEvent.click(screen.getByRole("checkbox", { name: "Import row 2" }));
    expect(screen.getByRole("cell", { name: "31/02/2026" })).toBeVisible();
  });

  it("lets the person write only the date, without the note beside it", async () => {
    renderImport({
      fields: [...fields, { key: "day", label: "Day", type: "date" }],
    });
    addFiles(csv("a.csv", "Code;Name;Day\n1;Anna;2026-10-31 (draft)"));
    await importButton("Import 0 rows");
    expect(screen.getByRole("textbox", { name: "Day, row 2" })).toHaveValue(
      "2026-10-31 (draft)",
    );
    correct("Day, row 2", "31/10/2026");
    expect(await importButton("Import 1 row")).toBeEnabled();
  });

  it("keeps a correction when its row scrolls away", async () => {
    renderImport();
    const lines = Array.from({ length: 300 }, (_, i) => `${i};N;1`);
    lines[0] = "0;N;many";
    addFiles(csv("a.csv", ["Code;Name;Hours", ...lines].join("\n")));
    const hours = await screen.findByRole("textbox", { name: "Hours, row 2" });
    fireEvent.change(hours, { target: { value: "7" } });
    fireEvent.scroll(screen.getByRole("table").parentElement!, {
      target: { scrollTop: 5000 },
    });
    expect(hours).not.toBeInTheDocument();
    expect(await importButton("Import 300 rows")).toBeEnabled();
  });

  it("shows the next file from its first row", async () => {
    renderImport();
    const lines = Array.from({ length: 300 }, (_, i) => `${i};N;1`);
    lines[250] = "250;N;many";
    addFiles(
      csv("a.csv", ["Code;Name;Hours", ...lines].join("\n")),
      csv("b.csv", "Code;Name\n1;Anna"),
    );
    await importButton("Import 300 rows");
    fireEvent.click(screen.getByRole("button", { name: "Go to the next one" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove a.csv" }));
    expect(screen.getByRole("cell", { name: "Anna" })).toBeInTheDocument();
  });

  it("goes from one problem to the next, across rows and files", async () => {
    renderImport();
    const lines = Array.from({ length: 300 }, (_, i) => `${i};N;1`);
    lines[250] = "250;;many";
    addFiles(
      csv("a.csv", ["Code;Name;Hours", ...lines].join("\n")),
      csv("b.csv", "Code;Name;Hours\n1;Anna;few"),
    );
    await importButton("Import 299 rows");
    expect(screen.getAllByRole("row").length).toBeLessThan(40);
    const next = screen.getByRole("button", { name: "Go to the next one" });

    fireEvent.click(next);
    expect(
      screen.getByRole("textbox", { name: "Name, row 252" }),
    ).toHaveFocus();
    fireEvent.change(document.activeElement!, { target: { value: "Ada" } });
    fireEvent.keyDown(document.activeElement!, { key: "Enter" });
    expect(
      screen.getByRole("textbox", { name: "Hours, row 252" }),
    ).toHaveFocus();
    fireEvent.click(next);
    expect(screen.getByRole("table", { name: "b.csv" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Hours, row 2" })).toHaveFocus();
    fireEvent.click(next);
    expect(
      screen.getByRole("textbox", { name: "Hours, row 252" }),
    ).toHaveFocus();
  });

  it("says why a file can't be read, and lets the person take it away", async () => {
    renderImport({ lang: "it" });
    addFiles(csv("a.pdf", "%PDF-1.7"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Questo file non si può leggere. Usa Excel, CSV, TXT o ODS.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Togli a.pdf" }));
    await waitFor(() =>
      expect(screen.queryByText("a.pdf")).not.toBeInTheDocument(),
    );
  });
});
