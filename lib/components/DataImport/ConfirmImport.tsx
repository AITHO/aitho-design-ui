import { dataImport } from "@styled/recipes";
import * as React from "react";
import { Dialog } from "../Dialog/Dialog";
import { Table } from "../Table/Table";
import type { DataImportField } from "./DataImport";
import {
  headersOf,
  showValue,
  type ImportRow,
  type SheetState,
} from "./importRows";
import { columnLetters } from "./matchColumns";
import type { DataImportText } from "./text";

interface ConfirmImportProps {
  open: boolean;
  sheets: { file: string; sheet: SheetState }[];
  /** The rows about to be imported. */
  rows: ImportRow[];
  fields: DataImportField[];
  /** What stays out of the import. */
  notes: string[];
  language: "en" | "it";
  text: DataImportText;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Last check before saving: which column each field is read from, with a value of the file. */
export const ConfirmImport: React.FC<ConfirmImportProps> = ({
  open,
  sheets,
  rows,
  fields,
  notes,
  language,
  text,
  onConfirm,
  onCancel,
}) => {
  const classes = dataImport();

  // Sheets read in the same way are shown once.
  const groups = new Map<string, { names: string[]; sheets: SheetState[] }>();
  for (const { file, sheet } of sheets) {
    if (!rows.some(({ sheetId }) => sheetId === sheet.id)) continue;
    const key =
      (headersOf(sheet) ?? sheet.id) + JSON.stringify(sheet.mapping.columns);
    const group = groups.get(key) ?? { names: [], sheets: [] };
    group.names.push([file, sheet.name].filter(Boolean).join(", "));
    group.sheets.push(sheet);
    groups.set(key, group);
  }

  return (
    <Dialog
      open={open}
      width="sm"
      title={text.confirmTitle(rows.length)}
      description={text.confirmHint}
      okText={text.import(rows.length)}
      cancelText={text.goBack}
      closeLabel={text.close}
      onOk={onConfirm}
      onCancel={onCancel}
    >
      <div className={classes.summary}>
        {[...groups].map(([key, { names, sheets: alike }]) => {
          const { headerRow, columns, guessed } = alike[0].mapping;
          const found = fields.filter((field) => field.key in columns);
          const absent = fields.filter((field) => !(field.key in columns));
          const own = rows.filter(({ sheetId }) =>
            alike.some(({ id }) => id === sheetId),
          );
          return (
            <section key={key}>
              <strong>{names.join(" · ")}</strong>
              <Table
                showPagination={false}
                rowsPerPage={fields.length}
                columns={[
                  { title: text.field, dataIndex: "field" },
                  { title: text.fileColumn, dataIndex: "column" },
                  { title: text.example, dataIndex: "example" },
                ]}
                data={found.map((field) => {
                  const column = columns[field.key];
                  const letters = columnLetters(column);
                  const isGuessed = guessed.includes(field.key);
                  const example = own.find(
                    ({ cells }) => cells[field.key].value !== null,
                  );
                  return {
                    id: field.key,
                    field: field.label,
                    column: (
                      <>
                        {alike[0].rows[headerRow]?.[column]}{" "}
                        <small
                          className={classes.status}
                          data-tone={isGuessed ? "attention" : undefined}
                        >
                          {isGuessed
                            ? text.toCheck(letters)
                            : text.inColumn(letters)}
                        </small>
                      </>
                    ),
                    example: showValue(
                      example?.cells[field.key].value ?? null,
                      field,
                      language,
                      text,
                    ),
                  };
                })}
              />
              {absent.length > 0 && (
                <p className={classes.note}>
                  {text.absentFields(
                    absent.map(({ label }) => label).join(", "),
                  )}
                </p>
              )}
            </section>
          );
        })}
        {notes.map((note) => (
          <p key={note} className={classes.note}>
            {note}
          </p>
        ))}
      </div>
    </Dialog>
  );
};
