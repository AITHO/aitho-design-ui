import { radioGroup, type RadioGroupVariantProps } from "@styled/recipes";
import * as React from "react";

export interface RadioGroupOption<Value extends string = string> {
  /** Value passed to `onChange` when the option is chosen. */
  value: Value;

  /** Text of the option. */
  label: React.ReactNode;

  /** *(optional)* Explanation shown under the text. */
  description?: React.ReactNode;

  /** *(optional)* Whether the option cannot be chosen. */
  disabled?: boolean;
}

export type RadioGroupProps<Value extends string = string> =
  RadioGroupVariantProps & {
    /** Question the options answer, shown above them. */
    label: React.ReactNode;

    /** Options to choose from, in the order they are shown. */
    options: readonly RadioGroupOption<Value>[];

    /** *(optional)* Value of the chosen option. */
    value?: Value;

    /** Function called with the value of the option the user chooses. */
    onChange: (value: Value) => void;

    /** *(optional)*
     * Whether the whole group is disabled.
     * @default false
     */
    disabled?: boolean;
  };

/**
 * A question with a few answers, all in sight, of which only one can be chosen.
 * Use `Select` when the options are many, `SegmentedControl` to switch between views.
 *
 * @param label - Question the options answer, shown above them.
 * @param options - Options to choose from, in the order they are shown.
 * @param value - *(optional)* Value of the chosen option.
 * @param onChange - Function called with the value of the option the user chooses.
 * @param disabled - *(optional)* Whether the whole group is disabled.
 * @param layout - *(optional)* Options in a row or in a column. Options: 'horizontal', 'vertical'.
 */
export const RadioGroup = <Value extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  layout,
}: Readonly<RadioGroupProps<Value>>) => {
  const classes = radioGroup({ layout });
  const id = React.useId();

  return (
    <fieldset className={classes.root} disabled={disabled}>
      <legend className={classes.legend}>{label}</legend>
      <div className={classes.options}>
        {options.map((option, index) => {
          // Not the value: a space in it would split the ids.
          const optionId = `${id}-${index}`;

          return (
            <label key={option.value} className={classes.option}>
              <input
                type="radio"
                name={id}
                value={option.value}
                checked={option.value === value}
                disabled={option.disabled}
                onChange={() => onChange(option.value)}
                className={classes.radio}
                // The name is the text alone: the explanation is read after it.
                aria-labelledby={`${optionId}-label`}
                aria-describedby={
                  option.description ? `${optionId}-description` : undefined
                }
              />
              <span className={classes.text}>
                <span id={`${optionId}-label`}>{option.label}</span>
                {option.description && (
                  <span
                    id={`${optionId}-description`}
                    className={classes.description}
                  >
                    {option.description}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
};

RadioGroup.displayName = "RadioGroup";
