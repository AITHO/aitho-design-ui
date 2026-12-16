import { dataImport } from "@styled/recipes";
import * as React from "react";
import type { DataImportField } from "./DataImport";
import type { SheetState } from "./importRows";
import { columnLetters } from "./matchColumns";
import type { DataImportText } from "./text";

const SHOWN_OPTIONS = 4;

interface FieldListProps {
  fields: DataImportField[];
  /** The sheet on screen: each field then shows its column. */
  sheet?: SheetState;
  text: DataImportText;
}

/** The data the app needs: what to prepare before adding a file, what was found after. */
export const FieldList: React.FC<FieldListProps> = ({
  fields,
  sheet,
  text,
}) => {
  const classes = dataImport();

  const hintOf = ({ type, options = [] }: DataImportField) => {
    if (type !== "choice") return type ? text.typeHint[type] : "";
    const names = options.map(({ value, label }) => label ?? value);
    return (
      names.slice(0, SHOWN_OPTIONS).join(", ") +
      (names.length > SHOWN_OPTIONS ? "…" : "")
    );
  };

  const stateOf = (field: DataImportField) => {
    if (!sheet) return { note: hintOf(field) };
    const { columns, guessed } = sheet.mapping;
    if (field.key in columns) {
      const isGuessed = guessed.includes(field.key);
      const letters = columnLetters(columns[field.key]);
      return {
        tone: isGuessed ? "attention" : "found",
        note: isGuessed ? text.toCheck(letters) : text.inColumn(letters),
      };
    }
    return field.required
      ? { tone: "error", note: text.missing }
      : { note: text.absent };
  };

  const groups = [
    { title: text.required, list: fields.filter((field) => field.required) },
    { title: text.optional, list: fields.filter((field) => !field.required) },
  ].filter(({ list }) => list.length > 0);

  return (
    <dl className={classes.fields}>
      {groups.map(({ title, list }) => (
        <div key={title}>
          <dt>{title}</dt>
          {list.map((field) => {
            const { tone, note } = stateOf(field);
            return (
              <dd key={field.key} className={classes.field} data-tone={tone}>
                {field.label}
                {note && <small>{note}</small>}
              </dd>
            );
          })}
        </div>
      ))}
    </dl>
  );
};
