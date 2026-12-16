import { CheckIcon } from "@radix-ui/react-icons";
import { dataImport } from "@styled/recipes";
import * as React from "react";
import { Checkbox } from "../Checkbox/Checkbox";
import { DropdownMenu } from "../DropdownMenu/DropdownMenu";
import { Input } from "../Input/Input";
import { Scrollbar } from "../Scrollbar/Scrollbar";
import { Select } from "../Select/Select";
import type { DataImportField } from "./DataImport";
import {
  showValue,
  isCorrected,
  type ImportCell,
  type ImportRow,
  type SheetState,
} from "./importRows";
import { columnsOf } from "./matchColumns";
import { isFilled } from "./readTables";
import type { DataImportText } from "./text";

const NONE = "none";

// Every row has the same height, so the ones on screen are known from the scroll position and a
// sheet of thousands of rows stays light.
const ROW_HEIGHT = 36;
const VISIBLE_ROWS = 12;
const OVERSCAN = 6;

// In characters, plus the padding: room for the name of a field, and no more than a phrase.
const clampWidth = (length: number) => Math.min(Math.max(length, 17), 32);
const widthOf = (characters: number, columns = 1) =>
  `calc(${characters}ch + ${columns * 1.25}rem)`;

/** A cell to bring on screen and focus; without `field`, the whole row. */
export interface CellTarget {
  row: ImportRow;
  field?: string;
}

interface FixCellProps {
  cell: ImportCell;
  field: DataImportField;
  label: string;
  language: "en" | "it";
  text: DataImportText;
  onFix: (value: string) => void;
  onNext: () => void;
}

/** A cell with a problem, or already corrected, to change in place. */
const FixCell: React.FC<FixCellProps> = ({
  cell,
  field,
  label,
  language,
  text,
  onFix,
  onNext,
}) => {
  const classes = dataImport();
  // Only while the person types: then the cell shows how the correction was read.
  const [draft, setDraft] = React.useState<string>();
  const noteId = React.useId();
  const borderColor = cell.problem ? "error" : "base";
  // What could not be read stays as it is in the file.
  const written =
    cell.value === null
      ? showValue(cell.raw, undefined, language, text)
      : showValue(cell.value, field, language, text);
  const applyDraft = () => {
    if (draft !== undefined && draft !== written) onFix(draft);
  };
  const apply = () => {
    applyDraft();
    setDraft(undefined);
  };
  // Scrolling away takes the cell off the page without a blur.
  const onLeave = React.useRef(applyDraft);
  React.useEffect(() => {
    onLeave.current = applyDraft;
  });
  React.useEffect(() => () => onLeave.current(), []);
  const options =
    field.type === "boolean"
      ? [
          { value: "true", textValue: text.yes },
          { value: "false", textValue: text.no },
        ]
      : field.options?.map(({ value, label: name }) => ({
          value,
          textValue: name ?? value,
        }));

  return (
    <div className={classes.fix}>
      {options ? (
        <label>
          <span className={classes.hidden}>{label}</span>
          <Select
            size="xs"
            borderColor={borderColor}
            value={cell.problem ? "" : String(cell.value ?? "")}
            placeholder={cell.raw === null ? cell.problem : String(cell.raw)}
            items={options}
            onValueChange={onFix}
            aria-invalid={Boolean(cell.problem)}
            aria-describedby={cell.problem && noteId}
          />
        </label>
      ) : (
        <Input
          aria-label={label}
          aria-invalid={Boolean(cell.problem)}
          aria-describedby={cell.problem && noteId}
          borderColor={borderColor}
          placeholder={cell.problem}
          value={draft ?? written}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={apply}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            // In a form, Enter would send it.
            event.preventDefault();
            apply();
            onNext();
          }}
        />
      )}
      {cell.problem && (
        <span id={noteId} className={classes.bubble}>
          {cell.problem}
        </span>
      )}
    </div>
  );
};

interface SheetGridProps {
  name: string;
  sheet: SheetState;
  /** The rows read from the sheet, saved and left out included; none when the sheet is left out. */
  rows: ImportRow[];
  fields: DataImportField[];
  /** Rows already saved. */
  done: ReadonlySet<string>;
  /** Rows the person left out. */
  skipped: ReadonlySet<string>;
  target?: CellTarget;
  language: "en" | "it";
  text: DataImportText;
  onColumnChange: (field: string, column: number | undefined) => void;
  onHeaderRowChange: (headerRow: number) => void;
  onSkip: (rowIds: string[], isSkipped: boolean) => void;
  onFix: (row: ImportRow, field: string, value: string) => void;
  /** Goes to the problem after the given cell. */
  onNext: (cell: CellTarget) => void;
}

/** The sheet as a spreadsheet shows it: the data is chosen and corrected on the cells themselves. */
export const SheetGrid: React.FC<SheetGridProps> = ({
  name,
  sheet,
  rows,
  fields,
  done,
  skipped,
  target,
  language,
  text,
  onColumnChange,
  onHeaderRowChange,
  onSkip,
  onFix,
  onNext,
}) => {
  const classes = dataImport();
  const { headerRow, columns: mapped, guessed } = sheet.mapping;
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const [firstRow, setFirstRow] = React.useState(0);
  const isFocusPending = React.useRef(false);
  // With Shift, as in a spreadsheet, a click reaches from the last row clicked.
  const isRange = React.useRef(false);
  const lastLine = React.useRef(0);

  const columns = React.useMemo(
    () => columnsOf(sheet.rows, headerRow),
    [sheet.rows, headerRow],
  );
  const rowCount = sheet.rows.length;
  const rowsByLine = React.useMemo(
    () => new Map(rows.map((row) => [row.line, row])),
    [rows],
  );
  const fieldByColumn = new Map(
    fields.map((field) => [mapped[field.key], field]),
  );
  const lettersOf = new Map(
    columns.map(({ index, letters }) => [index, letters]),
  );

  React.useLayoutEffect(() => {
    if (!target || !scrollerRef.current) return;
    isFocusPending.current = true;
    const row = Math.max(0, target.row.line - 4);
    scrollerRef.current.scrollTop = row * ROW_HEIGHT;
    setFirstRow(row);
  }, [target]);

  // The cell can be focused only once the rows around it are there.
  React.useEffect(() => {
    if (!isFocusPending.current) return;
    const control = scrollerRef.current?.querySelector<HTMLElement>(
      "[data-target] input, [data-target] button:last-of-type",
    );
    if (!control) return;
    isFocusPending.current = false;
    control.focus();
  }, [target, firstRow]);

  const stateOf = (index: number, row?: ImportRow) => {
    if (index === headerRow) return "header";
    if (index < headerRow) return "above";
    if (!row) return "out";
    if (done.has(row.id)) return "done";
    return skipped.has(row.id) ? "skipped" : "data";
  };

  const open = rows.filter(({ id }) => !done.has(id));
  const skippedCount = open.filter(({ id }) => skipped.has(id)).length;

  const toggleRow = (line: number, isChecked: boolean) => {
    const other = isRange.current ? lastLine.current || line : line;
    const [from, to] = [Math.min(line, other), Math.max(line, other)];
    onSkip(
      open
        .filter((row) => row.line >= from && row.line <= to)
        .map(({ id }) => id),
      !isChecked,
    );
    lastLine.current = line;
  };

  const widths = columns.map(({ length }) => clampWidth(length));
  const start = Math.max(0, firstRow - OVERSCAN);
  const end = Math.min(rowCount, firstRow + VISIBLE_ROWS + OVERSCAN);

  return (
    <div className={classes.grid}>
      <div
        ref={scrollerRef}
        className={classes.scroller}
        onScroll={({ currentTarget }) =>
          setFirstRow(Math.floor(currentTarget.scrollTop / ROW_HEIGHT))
        }
      >
        <table
          className={classes.table}
          aria-rowcount={rowCount + 1}
          style={{
            width: widthOf(
              widths.reduce((sum, width) => sum + width, 0),
              // The row numbers are as wide as the padding of four columns.
              columns.length + 4,
            ),
          }}
        >
          <caption className={classes.hidden}>{name}</caption>
          <thead>
            <tr aria-rowindex={1}>
              <td>
                {open.length > 0 && (
                  <div className={classes.rowHeader}>
                    <Checkbox
                      size="sm"
                      aria-label={text.importAll}
                      checked={
                        skippedCount === 0 ||
                        (skippedCount < open.length && "indeterminate")
                      }
                      squareIcon={skippedCount > 0}
                      onCheckedChange={(checked) =>
                        onSkip(
                          open.map(({ id }) => id),
                          checked !== true,
                        )
                      }
                    />
                  </div>
                )}
              </td>
              {columns.map(({ index, letters }, position) => {
                const field = fieldByColumn.get(index);
                const isGuessed = field && guessed.includes(field.key);
                return (
                  <th
                    key={index}
                    scope="col"
                    style={{ width: widthOf(widths[position]) }}
                    data-used={Boolean(field) || undefined}
                    data-guessed={isGuessed || undefined}
                    title={isGuessed ? text.guessed : undefined}
                  >
                    <label>
                      <span className={classes.hidden}>
                        {text.column(letters)}
                      </span>
                      <span className={classes.letters} aria-hidden="true">
                        {letters}
                      </span>
                      <Select
                        size="xs"
                        searchable={fields.length > 12}
                        value={field?.key ?? NONE}
                        onValueChange={(key) =>
                          key === NONE
                            ? field && onColumnChange(field.key, undefined)
                            : onColumnChange(key, index)
                        }
                        items={[
                          ...fields.map(({ key, label }) => {
                            const other = lettersOf.get(mapped[key]);
                            return {
                              value: key,
                              textValue:
                                other && other !== letters
                                  ? text.nowIn(label, other)
                                  : label,
                            };
                          }),
                          { value: NONE, textValue: text.notImported },
                        ]}
                      />
                    </label>
                  </th>
                );
              })}
            </tr>
          </thead>
          {start > 0 && (
            <tbody aria-hidden="true">
              <tr>
                <td style={{ height: start * ROW_HEIGHT }} />
              </tr>
            </tbody>
          )}
          <tbody>
            {sheet.rows.slice(start, end).map((raw, offset) => {
              const index = start + offset;
              const row = rowsByLine.get(index + 1);
              const state = stateOf(index, row);
              const problem = state === "data" ? row?.problem : undefined;
              const isTarget = row !== undefined && row.id === target?.row.id;
              return (
                <tr key={index} data-state={state} aria-rowindex={index + 2}>
                  <th
                    scope="row"
                    data-target={(isTarget && !target?.field) || undefined}
                  >
                    <div className={classes.rowHeader}>
                      {state === "done" && <CheckIcon />}
                      {row && (state === "data" || state === "skipped") && (
                        <Checkbox
                          size="sm"
                          aria-label={text.importRow(row.line)}
                          checked={state === "data"}
                          onClick={(event) => {
                            isRange.current = event.shiftKey;
                          }}
                          onCheckedChange={(checked) =>
                            toggleRow(row.line, checked === true)
                          }
                        />
                      )}
                      {isFilled(raw) ? (
                        <DropdownMenu
                          size="sm"
                          side="right"
                          trigger={
                            <button
                              type="button"
                              className={classes.rowNumber}
                              data-tone={problem && "error"}
                              aria-label={[text.row(index + 1), problem]
                                .filter(Boolean)
                                .join(": ")}
                            >
                              {index + 1}
                            </button>
                          }
                          menuContent={[
                            state === "header"
                              ? {
                                  type: "item",
                                  text: text.noHeaderRow,
                                  onClick: () => onHeaderRowChange(-1),
                                }
                              : {
                                  type: "item",
                                  text: text.headerRow,
                                  onClick: () => onHeaderRowChange(index),
                                },
                          ]}
                        />
                      ) : (
                        <span className={classes.rowNumber}>{index + 1}</span>
                      )}
                      {problem && (
                        <span className={classes.bubble}>{problem}</span>
                      )}
                    </div>
                  </th>
                  {columns.map(({ index: column }) => {
                    const field = fieldByColumn.get(column);
                    const cell = field && row?.cells[field.key];
                    const value =
                      cell && !cell.problem
                        ? cell.value
                        : (raw[column] ?? null);
                    const isEditable =
                      state === "data" &&
                      cell &&
                      (cell.problem || isCorrected(cell));
                    const shown = showValue(
                      value,
                      cell && field,
                      language,
                      text,
                    );
                    return (
                      <td
                        key={column}
                        title={shown.length > 20 ? shown : undefined}
                        data-used={Boolean(field) || undefined}
                        data-number={typeof value === "number" || undefined}
                        // A title runs over the empty cells beside it.
                        data-spill={
                          (state === "above" &&
                            !isFilled(raw.slice(column + 1))) ||
                          undefined
                        }
                        data-fix={Boolean(isEditable) || undefined}
                        data-target={
                          (isTarget && target?.field === field?.key) ||
                          undefined
                        }
                      >
                        {row && field && isEditable ? (
                          <FixCell
                            cell={cell}
                            field={field}
                            label={text.fix(field.label, index + 1)}
                            language={language}
                            text={text}
                            onFix={(fixed) => onFix(row, field.key, fixed)}
                            onNext={() => onNext({ row, field: field.key })}
                          />
                        ) : (
                          shown
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
          {/* One more row, with room for the message of the last one. */}
          <tbody aria-hidden="true">
            <tr>
              <td style={{ height: (rowCount - end + 1) * ROW_HEIGHT }} />
            </tr>
          </tbody>
        </table>
      </div>
      <Scrollbar targetRef={scrollerRef} />
      <Scrollbar targetRef={scrollerRef} orientation="horizontal" />
    </div>
  );
};
