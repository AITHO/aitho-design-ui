import {
  Cross2Icon,
  ExclamationTriangleIcon,
  FileTextIcon,
  PlusIcon,
  UploadIcon,
} from "@radix-ui/react-icons";
import { dataImport, fileUpload } from "@styled/recipes";
import { nanoid } from "nanoid";
import * as React from "react";
import { Button } from "../Button/Button";
import { Checkbox } from "../Checkbox/Checkbox";
import { resolveLang } from "../DatePicker/dateUtils";
import { ConfirmImport } from "./ConfirmImport";
import { FieldList } from "./FieldList";
import {
  flagRepeats,
  hasProblem,
  headersOf,
  isTotalRow,
  missingFields,
  rowIdOf,
  rowsOf,
  toImportedRow,
  type Fixes,
  type ImportRow,
  type SheetState,
} from "./importRows";
import { detectMapping, mapColumns } from "./matchColumns";
import {
  ACCEPTED_FILES,
  loadSheetJs,
  ReadError,
  readTables,
} from "./readTables";
import { SheetGrid, type CellTarget } from "./SheetGrid";
import { TEXT } from "./text";

/** A converted value: a date is `YYYY-MM-DD`, an empty cell is `null`. */
export type DataImportValue = string | number | boolean | null;

export interface DataImportOption {
  /** The value given to `onImport`. */
  value: string;

  /** *(optional)*
   * The text shown for the option; the value when left out.
   */
  label?: string;

  /** *(optional)*
   * Other ways files write this option.
   */
  aliases?: string[];
}

export interface DataImportField {
  /** Name of the value in the rows given to `onImport`. */
  key: string;

  /** Name of the field shown to the person, also searched among the column names. */
  label: string;

  /** *(optional)*
   * Type of the value.
   * @default "text"
   */
  type?: "text" | "number" | "date" | "boolean" | "choice";

  /** *(optional)*
   * Whether every row needs a value.
   * @default false
   */
  required?: boolean;

  /** *(optional)*
   * Whether two rows can't have the same value.
   * @default false
   */
  unique?: boolean;

  /** *(optional)*
   * Other names that files give to the column.
   */
  aliases?: string[];

  /** *(optional)*
   * The accepted values, for the `choice` type.
   */
  options?: DataImportOption[];

  /** *(optional)*
   * Further check on a value that has the right type: returns what is wrong, or nothing.
   */
  validate?: (value: NonNullable<DataImportValue>) => string | undefined;
}

export interface DataImportRow {
  /** Identifies the row in the problems returned by `onImport`. */
  id: string;

  /** Name of the file the row comes from. */
  file: string;

  /** Name of the sheet, empty for a text file. */
  sheet: string;

  /** Number of the row in the file. */
  line: number;

  /** The converted values by field key; `null` where the file has none. */
  values: Record<string, DataImportValue>;
}

export interface DataImportProblem {
  /** The `id` of the row. */
  rowId: string;

  /** *(optional)*
   * Key of the field to correct; without it the problem is about the whole row.
   */
  field?: string;

  /** What is wrong, shown to the person. */
  message: string;
}

export interface DataImportProps {
  /** The data the app needs. Columns are matched to these fields by name. */
  fields: DataImportField[];

  /**
   * Saves the rows without problems. Return the problems found while saving, if any: they are
   * shown on their rows and none of the rows counts as imported.
   */
  onImport: (
    rows: DataImportRow[],
  ) => void | DataImportProblem[] | Promise<void | DataImportProblem[]>;

  /** *(optional)*
   * The most rows a sheet or a text file can have.
   * @default 5000
   */
  maxRows?: number;

  /** *(optional)*
   * Language of the built-in texts: 'it' or 'en'. Defaults to the document language.
   */
  lang?: string;
}

interface ImportFile {
  id: string;
  file: File;
  /** Missing while the file is being read, or when it can't be. */
  sheets?: SheetState[];
  /** The `id` of the sheet on screen. */
  shown?: string;
  problem?: string;
}

const isSameFile = (a: File, b: File) =>
  a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

const readSheets = async (
  file: File,
  fields: DataImportField[],
  maxRows: number,
): Promise<Pick<ImportFile, "sheets" | "shown">> => {
  const tables = await readTables(file, maxRows);
  const matches = tables.map(({ rows }) => detectMapping(rows, fields));
  const bestScore = Math.max(...matches.map(({ score }) => score));
  const best = matches.findIndex(({ score }) => score === bestScore);
  const sheets = tables.map((table, index) => {
    const { headerRow, columns, guessed } = matches[index];
    return {
      ...table,
      id: nanoid(),
      included: index === best,
      mapping: { headerRow, columns, guessed },
    };
  });
  return { sheets, shown: sheets[best].id };
};

const namesOf = (fields: DataImportField[]) =>
  fields.map(({ label }) => label).join(", ");

/**
 * Imports rows from any spreadsheet or text file: recognises the columns whatever their names and
 * order, shows the data before saving it and lets the person correct it in place. Spreadsheets
 * need the optional peer dependency `@e965/xlsx`.
 *
 * @param fields - The data the app needs.
 * @param onImport - Saves the rows, and returns the problems found while saving.
 * @param maxRows - *(optional)* The most rows a sheet or a text file can have.
 * @param lang - *(optional)* Language of the built-in texts. Options: 'it', 'en'.
 */
export const DataImport: React.FC<DataImportProps> = ({
  fields,
  onImport,
  maxRows = 5000,
  lang,
}) => {
  const classes = dataImport();
  const uploadClasses = fileUpload();
  const language = resolveLang(lang);
  const text = TEXT[language];
  const inputRef = React.useRef<HTMLInputElement>(null);

  const [files, setFiles] = React.useState<ImportFile[]>([]);
  const [fixes, setFixes] = React.useState<Fixes>({});
  const [refused, setRefused] = React.useState<DataImportProblem[]>([]);
  // Rows already saved while the others are corrected, also from files no longer listed.
  const [saved, setSaved] = React.useState<ImportRow[]>([]);
  // Rows the person left out, such as a total at the bottom.
  const [skipped, setSkipped] = React.useState<ReadonlySet<string>>(new Set());
  const [activeId, setActiveId] = React.useState("");
  const [target, setTarget] = React.useState<CellTarget>();
  const [isDragging, setIsDragging] = React.useState(false);
  const [isConfirming, setIsConfirming] = React.useState(false);
  const [isImporting, setIsImporting] = React.useState(false);
  const [imported, setImported] = React.useState(0);
  const [error, setError] = React.useState("");

  // What is being confirmed or saved stays as the person saw it.
  const isLocked = isConfirming || isImporting;
  const active = files.find(({ id }) => id === activeId) ?? files[0];
  const shownSheet = active?.sheets?.find(({ id }) => id === active.shown);

  const isReading = files.some(({ sheets, problem }) => !sheets && !problem);
  const included = files.flatMap((item) =>
    (item.sheets ?? [])
      .filter((sheet) => sheet.included)
      .map((sheet) => ({ item, sheet })),
  );
  const incomplete = included.find(
    ({ sheet }) => missingFields(fields, sheet).length > 0,
  );

  const allRows = React.useMemo(
    () =>
      files.flatMap(({ file, sheets = [] }) =>
        sheets
          .filter((sheet) => sheet.included)
          .flatMap((sheet) =>
            rowsOf(sheet, file.name, fields, fixes, refused, language, text),
          ),
      ),
    [files, fields, fixes, refused, language, text],
  );
  const done = React.useMemo(() => new Set(saved.map(({ id }) => id)), [saved]);
  const rows = React.useMemo(() => {
    const open = allRows.filter(({ id }) => !done.has(id) && !skipped.has(id));
    return flagRepeats([...saved, ...open], fields, text);
  }, [allRows, saved, done, skipped, fields, text]);

  const toImport = rows.filter(
    ({ id, sheetId }) =>
      !done.has(id) &&
      included.some(
        ({ sheet }) =>
          sheet.id === sheetId && missingFields(fields, sheet).length === 0,
      ),
  );
  const toFix = toImport.filter(hasProblem);
  const ready = toImport.filter((row) => !hasProblem(row));
  const skippedRows = allRows.filter(({ id }) => skipped.has(id));

  const skipRows = (rowIds: string[], isSkipped: boolean) =>
    setSkipped((current) => {
      const next = new Set(current);
      for (const id of rowIds) {
        if (isSkipped) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const addFiles = (added: File[]) => {
    if (isLocked) return;
    const unknown = added
      .filter((file) => !files.some((known) => isSameFile(known.file, file)))
      .map((file): ImportFile => ({ id: nanoid(), file }));
    setImported(0);
    setError("");
    setFiles((current) => [...current, ...unknown]);
    if (unknown.length > 0) setActiveId(unknown[0].id);
    for (const { id, file } of unknown) {
      void readSheets(file, fields, maxRows)
        .catch((reason: unknown) => {
          if (reason instanceof ReadError) {
            return { problem: text.readProblem[reason.problem] };
          }
          console.error(reason);
          return { problem: text.readProblem.unsupported };
        })
        .then((result: Partial<ImportFile>) => {
          setFiles((current) =>
            current.map((item) =>
              item.id === id ? { ...item, ...result } : item,
            ),
          );
          const totals = (result.sheets ?? []).flatMap((sheet) =>
            sheet.rows.flatMap((row, index) =>
              isTotalRow(row) ? [rowIdOf(sheet, index + 1)] : [],
            ),
          );
          skipRows(totals, true);
        });
    }
  };

  // Cells copied from a spreadsheet arrive as text separated by tabs.
  React.useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const content = event.clipboardData?.getData("text/plain") ?? "";
      const isTyping =
        event.target instanceof Element &&
        event.target.closest("input, textarea, [contenteditable]");
      const isTable = /[\t\n]/.test(content.trim());
      if (event.defaultPrevented || isTyping || isLocked || !isTable) return;
      // It also tells the other imports on the page that the cells are taken.
      event.preventDefault();
      addFiles([new File([content], text.pasted)]);
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  });

  const updateSheets = (update: (sheet: SheetState) => SheetState) =>
    setFiles((current) =>
      current.map((item) => ({ ...item, sheets: item.sheets?.map(update) })),
    );

  const updateSheet = (id: string, change: Partial<SheetState>) =>
    updateSheets((sheet) =>
      sheet.id === id ? { ...sheet, ...change } : sheet,
    );

  // Sheets with the same header take the same choice, so it is made once for all of them.
  const changeColumn = (
    changed: SheetState,
    field: string,
    column: number | undefined,
  ) => {
    const headers = headersOf(changed);
    updateSheets((sheet) => {
      const isAlike = headers !== undefined && headersOf(sheet) === headers;
      if (sheet.id !== changed.id && !isAlike) return sheet;
      const columns = Object.fromEntries(
        Object.entries(sheet.mapping.columns).filter(
          ([key, index]) => key !== field && index !== column,
        ),
      );
      if (column !== undefined) columns[field] = column;
      const guessed = sheet.mapping.guessed.filter(
        (key) => key !== field && key in columns,
      );
      return { ...sheet, mapping: { ...sheet.mapping, columns, guessed } };
    });
    setRefused([]);
  };

  const fixCell = (row: ImportRow, field: string, value: string) => {
    setFixes((current) => ({ ...current, [row.cells[field].fixKey]: value }));
    setRefused((current) => current.filter(({ rowId }) => rowId !== row.id));
  };

  const changeHeaderRow = (sheet: SheetState, headerRow: number) => {
    const { score, ...found } = mapColumns(sheet.rows, fields, headerRow);
    updateSheet(sheet.id, {
      // A row with unknown names keeps the columns already chosen.
      mapping: score > 0 ? found : { ...sheet.mapping, headerRow },
    });
    setRefused([]);
  };

  const showSheet = (fileId: string, sheetId: string, cell?: CellTarget) => {
    setActiveId(fileId);
    setFiles((current) =>
      current.map((item) =>
        item.id === fileId ? { ...item, shown: sheetId } : item,
      ),
    );
    setTarget(cell);
  };

  const showNextProblem = (from = target) => {
    const problems = toFix.flatMap((row): CellTarget[] => [
      ...(row.problem ? [{ row }] : []),
      ...fields
        .filter(({ key }) => row.cells[key]?.problem)
        .map(({ key }) => ({ row, field: key })),
    ]);
    if (problems.length === 0) return;
    const last = problems.findIndex(
      ({ row, field }) => row.id === from?.row.id && field === from?.field,
    );
    const next = problems[(last + 1) % problems.length];
    const owner = included.find(({ sheet }) => sheet.id === next.row.sheetId);
    if (owner) showSheet(owner.item.id, owner.sheet.id, next);
  };

  const downloadTemplate = async () => {
    try {
      const { utils, writeFile } = await loadSheetJs();
      const book = utils.book_new();
      const headers = fields.map(({ label }) => label);
      utils.book_append_sheet(book, utils.aoa_to_sheet([headers]));
      writeFile(book, text.templateFile);
    } catch (reason) {
      console.error(reason);
      setError(text.templateError);
    }
  };

  const importRows = async () => {
    setIsImporting(true);
    setImported(0);
    setError("");
    try {
      const problems = await onImport(
        ready.map((row) => toImportedRow(row, fields)),
      );
      if (problems && problems.length > 0) {
        // The rows refused before are still to correct.
        setRefused((current) => [...current, ...problems]);
        return;
      }
      setImported(ready.length);
      if (toFix.length > 0) {
        setSaved((current) => [...current, ...ready]);
        // A file with nothing left to correct has been imported.
        const sheetsToFix = new Set(toFix.map(({ sheetId }) => sheetId));
        const isOpen = ({ sheets = [] }: ImportFile) =>
          sheets.some(({ id }) => sheetsToFix.has(id));
        setFiles((current) => current.filter(isOpen));
      } else {
        setFiles([]);
        setFixes({});
        setRefused([]);
        setSaved([]);
        setSkipped(new Set());
      }
    } catch (reason) {
      console.error(reason);
      setError(text.importError);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <fieldset
      className={classes.root}
      disabled={isImporting}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsDragging(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        addFiles(Array.from(event.dataTransfer.files));
      }}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPTED_FILES}
        className={uploadClasses.hiddenFileInput}
        data-testid="data-import-input"
        onChange={(event) => {
          addFiles(Array.from(event.target.files ?? []));
          // So that a file taken away can be chosen again.
          event.target.value = "";
        }}
      />
      <output className={classes.imported}>
        {imported > 0 && text.imported(imported)}
      </output>

      {files.length === 0 ? (
        <>
          <FieldList fields={fields} text={text} />
          <button
            type="button"
            className={`${uploadClasses.fileLabel} ${classes.dropzone}`}
            data-dragging={isDragging || undefined}
            onClick={() => inputRef.current?.click()}
          >
            <UploadIcon className={uploadClasses.iconFileInputStyle} />
            {text.drop}
            <span className={classes.note}>{text.formats}</span>
          </button>
          <div>
            <Button
              type="button"
              variant="transparent"
              size="sm"
              onClick={() => void downloadTemplate()}
            >
              {text.template}
            </Button>
          </div>
        </>
      ) : (
        <div className={classes.files} data-dragging={isDragging || undefined}>
          {files.map(({ id, file, problem }) => (
            <div
              key={id}
              className={classes.file}
              data-active={id === active.id || undefined}
              data-tone={problem && "error"}
            >
              <Button
                type="button"
                variant="transparent"
                size="sm"
                icon={{
                  data: problem ? ExclamationTriangleIcon : FileTextIcon,
                }}
                aria-pressed={id === active.id}
                onClick={() => {
                  setActiveId(id);
                  setTarget(undefined);
                }}
              >
                <span className={classes.fileName}>{file.name}</span>
              </Button>
              <Button
                type="button"
                variant="transparent"
                size="xs"
                icon={{ data: Cross2Icon }}
                aria-label={text.remove(file.name)}
                onClick={() =>
                  setFiles((current) =>
                    current.filter((item) => item.id !== id),
                  )
                }
              />
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            icon={{ data: PlusIcon }}
            onClick={() => inputRef.current?.click()}
          >
            {text.addFiles}
          </Button>
        </div>
      )}

      {active?.problem && (
        <p role="alert" className={classes.status} data-tone="error">
          {active.problem}
        </p>
      )}
      {active && !active.problem && !active.sheets && (
        <p className={classes.status}>{text.reading}</p>
      )}
      {active?.sheets && shownSheet && (
        <>
          <FieldList fields={fields} sheet={shownSheet} text={text} />
          <p className={classes.note}>{text.howTo}</p>
          <div>
            <SheetGrid
              key={shownSheet.id}
              name={[active.file.name, shownSheet.name]
                .filter(Boolean)
                .join(", ")}
              sheet={shownSheet}
              rows={[...rows, ...skippedRows].filter(
                ({ sheetId }) => sheetId === shownSheet.id,
              )}
              fields={fields}
              done={done}
              skipped={skipped}
              target={
                target?.row.sheetId === shownSheet.id ? target : undefined
              }
              language={language}
              text={text}
              onColumnChange={(field, column) =>
                changeColumn(shownSheet, field, column)
              }
              onHeaderRowChange={(row) => changeHeaderRow(shownSheet, row)}
              onSkip={skipRows}
              onFix={fixCell}
              onNext={showNextProblem}
            />
            {active.sheets.length > 1 && (
              <div className={classes.sheets}>
                {active.sheets.map(({ id, name, included: isIncluded }) => (
                  <div
                    key={id}
                    className={classes.sheet}
                    data-active={id === shownSheet.id || undefined}
                  >
                    <Checkbox
                      size="sm"
                      aria-label={text.importSheet(name)}
                      checked={isIncluded}
                      onCheckedChange={(checked) => {
                        updateSheet(id, { included: checked === true });
                        showSheet(active.id, id);
                      }}
                    />
                    <Button
                      type="button"
                      variant="transparent"
                      size="xs"
                      aria-pressed={id === shownSheet.id}
                      onClick={() => showSheet(active.id, id)}
                    >
                      {name}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {error && (
        <p role="alert" className={classes.status} data-tone="error">
          {error}
        </p>
      )}
      {included.length > 0 && (
        <div className={classes.footer}>
          {incomplete ? (
            <>
              <span className={classes.status} data-tone="error">
                {text.blocked(
                  incomplete.item.file.name,
                  namesOf(missingFields(fields, incomplete.sheet)),
                )}
              </span>
              {incomplete.sheet.id !== shownSheet?.id && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    showSheet(incomplete.item.id, incomplete.sheet.id)
                  }
                >
                  {text.showFile}
                </Button>
              )}
            </>
          ) : (
            toFix.length > 0 && (
              <>
                <span className={classes.status} data-tone="error">
                  {text.problems(toFix.length)}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => showNextProblem()}
                >
                  {text.nextProblem}
                </Button>
              </>
            )
          )}
          <span className={classes.note}>
            {skippedRows.length > 0 && text.skipped(skippedRows.length)}
          </span>
          <Button
            type="button"
            disabled={
              isReading ||
              isImporting ||
              Boolean(incomplete) ||
              ready.length === 0
            }
            onClick={() => setIsConfirming(true)}
          >
            {isImporting ? text.importing : text.import(ready.length)}
          </Button>
        </div>
      )}
      <ConfirmImport
        open={isConfirming}
        sheets={included.map(({ item, sheet }) => ({
          file: item.file.name,
          sheet,
        }))}
        rows={ready}
        fields={fields}
        notes={[
          ...(toFix.length > 0 ? [text.problems(toFix.length)] : []),
          ...(skippedRows.length > 0 ? [text.skipped(skippedRows.length)] : []),
        ]}
        language={language}
        text={text}
        onCancel={() => setIsConfirming(false)}
        onConfirm={() => {
          // The dialog takes a moment to fade out: a double click would save twice.
          if (!isConfirming) return;
          setIsConfirming(false);
          void importRows();
        }}
      />
    </fieldset>
  );
};

DataImport.displayName = "DataImport";
