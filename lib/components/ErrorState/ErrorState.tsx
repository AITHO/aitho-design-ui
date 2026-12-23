import { errorState, type ErrorStateVariantProps } from "@styled/recipes";
import * as React from "react";
import { Button } from "../Button/Button";

export type ErrorStateProps = ErrorStateVariantProps & {
  /** What could not be loaded or done. */
  message: React.ReactNode;

  /** *(optional)*
   * Function called by the button that tries again. Without it there is no button.
   */
  onRetry?: () => void;

  /** *(optional)*
   * Text of the button.
   * @default "Retry"
   */
  retryLabel?: string;

  /** *(optional)*
   * Turns the button off while the new attempt is running.
   * @default false
   */
  retrying?: boolean;
};

/**
 * Says that something could not be loaded and lets the user try again.
 *
 * @param message - What could not be loaded or done.
 * @param onRetry - *(optional)* Function called by the button that tries again.
 * @param retryLabel - *(optional)* Text of the button.
 * @param retrying - *(optional)* Turns the button off while the new attempt is running.
 * @param layout - *(optional)* 'block' takes the place of the missing content, 'inline' is a row next to other content. Options: 'block', 'inline'.
 */
export const ErrorState: React.FC<ErrorStateProps> = ({
  message,
  onRetry,
  retryLabel = "Retry",
  retrying = false,
  layout,
}) => {
  const classes = errorState({ layout });

  // Spans, so the inline layout is also valid inside a paragraph.
  return (
    <span role="alert" className={classes.root}>
      <span>{message}</span>
      {onRetry && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={retrying}
          onClick={onRetry}
        >
          {retryLabel}
        </Button>
      )}
    </span>
  );
};

ErrorState.displayName = "ErrorState";
