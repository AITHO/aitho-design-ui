import {
  CheckIcon,
  ChevronDownIcon,
  DownloadIcon,
  FileTextIcon,
  TableIcon,
  UpdateIcon,
} from "@radix-ui/react-icons";
import { exportButton } from "@styled/recipes";
import * as React from "react";
import { Button, type ButtonProps } from "../Button/Button";
import { DropdownMenu } from "../DropdownMenu/DropdownMenu";

export interface ExportOption<Value extends string = string> {
  /** Value passed to `onExport` when the option is chosen. */
  value: Value;

  /** Name of the file or of the format, such as "Excel". */
  label: string;

  /** *(optional)* File extension without the dot, such as "xlsx". */
  extension?: string;
}

export type ExportButtonProps<Value extends string = string> = Omit<
  ButtonProps,
  "children" | "icon" | "iconPosition" | "onClick"
> & {
  /** What can be exported from here. With one option the button exports it, with more it opens a menu. */
  options: readonly ExportOption<Value>[];

  /** Function called with the chosen option. While its promise is pending the button says that the file
   * is being prepared; if it resolves to `true` it says for a moment that the file was downloaded.
   * Tell the user about a failure in here: the button only logs the error and goes back to its label.
   */
  onExport: (value: Value) => void | Promise<boolean | void>;

  /** *(optional)*
   * Text of the button. With one option its name follows.
   * @default "Export"
   */
  label?: string;

  /** *(optional)*
   * Text shown while the file is being prepared.
   * @default "Preparing the file"
   */
  busyLabel?: string;

  /** *(optional)*
   * Text shown for a moment after the download.
   * @default "Downloaded"
   */
  doneLabel?: string;
};

const DONE_MS = 2000;
const SHEET_EXTENSIONS = new Set(["csv", "ods", "xls", "xlsx"]);
const ICONS = { idle: DownloadIcon, busy: UpdateIcon, done: CheckIcon };

/**
 * Downloads a file. The page says which files or formats it has: one is downloaded with a click, more
 * than one are listed in a menu.
 *
 * @param options - What can be exported from here.
 * @param onExport - Function called with the chosen option. A promise resolved to `true` means the file was downloaded.
 * @param label - *(optional)* Text of the button. With one option its name follows.
 * @param busyLabel - *(optional)* Text shown while the file is being prepared.
 * @param doneLabel - *(optional)* Text shown for a moment after the download.
 * @param variant - *(optional)* The color scheme of the button, `outline` by default.
 */
export const ExportButton = <Value extends string>({
  options,
  onExport,
  label = "Export",
  busyLabel = "Preparing the file",
  doneLabel = "Downloaded",
  variant = "outline",
  ...buttonProps
}: Readonly<ExportButtonProps<Value>>) => {
  const classes = exportButton();
  const [status, setStatus] = React.useState<keyof typeof ICONS>("idle");
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  // A second click arrives before the state does.
  const isBusyRef = React.useRef(false);

  React.useEffect(() => {
    if (status !== "done") return undefined;
    const timeout = setTimeout(() => setStatus("idle"), DONE_MS);
    return () => clearTimeout(timeout);
  }, [status]);

  const run = async (value: Value) => {
    if (isBusyRef.current) return;
    let isDownloaded = false;
    try {
      const result = onExport(value);
      if (!result) return;

      isBusyRef.current = true;
      setStatus("busy");
      isDownloaded = (await result) === true;
    } catch (error) {
      console.error(error);
    }
    isBusyRef.current = false;
    setStatus(isDownloaded ? "done" : "idle");
  };

  if (options.length === 0) return null;

  const isBusy = status === "busy";
  const hasMenu = options.length > 1;
  const idleLabel =
    options.length === 1 ? `${label} ${options[0].label}` : label;
  const statusLabel = { idle: "", busy: busyLabel, done: doneLabel }[status];

  const button = (
    <Button
      type="button"
      variant={variant}
      {...buttonProps}
      icon={{ data: ICONS[status] }}
      // Not `disabled`: the button would lose the focus while it works.
      aria-disabled={isBusy || undefined}
      aria-busy={isBusy}
      onClick={hasMenu ? undefined : () => void run(options[0].value)}
    >
      {statusLabel || idleLabel}
      {hasMenu && status === "idle" && <ChevronDownIcon />}
    </Button>
  );

  return (
    <span className={classes.root} data-status={status}>
      {hasMenu ? (
        <DropdownMenu
          trigger={button}
          open={isMenuOpen}
          onOpenChange={(open) => setIsMenuOpen(open && !isBusy)}
          side="bottom"
          align="end"
          menuContent={options.map((option) => ({
            type: "item",
            text: option.label,
            leftSlot: SHEET_EXTENSIONS.has(option.extension ?? "") ? (
              <TableIcon />
            ) : (
              <FileTextIcon />
            ),
            rightSlot: option.extension && `.${option.extension}`,
            onClick: () => {
              setIsMenuOpen(false);
              void run(option.value);
            },
          }))}
        />
      ) : (
        button
      )}
      <output className={classes.status}>{statusLabel}</output>
    </span>
  );
};

ExportButton.displayName = "ExportButton";
