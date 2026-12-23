import { segmentedControl } from "@styled/recipes";
import * as React from "react";

export interface SegmentedControlOption<Value extends string = string> {
  /** Value passed to `onChange` when the option is chosen. */
  value: Value;

  /** Text shown in the option. */
  label: React.ReactNode;
}

export interface SegmentedControlProps<Value extends string = string> {
  /** Accessible name of the group of options. */
  label: string;

  /** Options to choose from, in the order they are shown. */
  options: readonly SegmentedControlOption<Value>[];

  /** Value of the selected option. */
  value: Value;

  /** Function called with the value of the option the user chooses. */
  onChange: (value: Value) => void;
}

/**
 * A row of options of which one is always selected, to switch between views of the same content.
 * Use `Tab` when each option has its own panel, `Select` when the options are many.
 *
 * @param label - Accessible name of the group of options.
 * @param options - Options to choose from, in the order they are shown.
 * @param value - Value of the selected option.
 * @param onChange - Function called with the value of the option the user chooses.
 */
export const SegmentedControl = <Value extends string>({
  label,
  options,
  value,
  onChange,
}: Readonly<SegmentedControlProps<Value>>) => {
  const classes = segmentedControl();
  const rootRef = React.useRef<HTMLFieldSetElement>(null);
  const indicatorRef = React.useRef<HTMLSpanElement>(null);

  // The background of the selected option is one element, measured on it, so it slides to the next
  // one in every browser. Until `data-ready` the option has its own background and nothing slides.
  React.useLayoutEffect(() => {
    const root = rootRef.current;
    const indicator = indicatorRef.current;
    if (!root || !indicator) return;

    const place = () => {
      const active = root.querySelector<HTMLElement>('[aria-pressed="true"]');
      indicator.style.opacity = active ? "1" : "0";
      if (!active) return;
      indicator.style.width = `${active.offsetWidth}px`;
      indicator.style.height = `${active.offsetHeight}px`;
      indicator.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`;
    };
    place();

    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(place);
    // The root too: a narrower row can wrap an option without resizing it.
    for (const element of [root, ...root.children]) observer?.observe(element);
    const frame = requestAnimationFrame(() => {
      root.dataset.ready = "";
    });

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [options, value]);

  return (
    <fieldset ref={rootRef} aria-label={label} className={classes.root}>
      <span
        ref={indicatorRef}
        className={classes.indicator}
        aria-hidden="true"
        data-testid="segmented-control-indicator"
      />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={classes.option}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  );
};

SegmentedControl.displayName = "SegmentedControl";
