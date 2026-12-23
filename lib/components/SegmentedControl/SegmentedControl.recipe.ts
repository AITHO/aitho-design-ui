import { defineSlotRecipe } from "@pandacss/dev";

export const segmentedControlRecipe = defineSlotRecipe({
  className: "segmented-control",
  slots: ["root", "indicator", "option"],
  base: {
    root: {
      // A <fieldset>: no browser margin or min-width.
      margin: 0,
      minWidth: 0,
      position: "relative",
      display: "inline-flex",
      flexWrap: "wrap",
      gap: "4px",
      maxWidth: "100%",
      padding: "3px",
      border: "1px solid",
      borderColor: "border-color",
      borderRadius: "radius",
      backgroundColor: "background-secondary",
      userSelect: "none",
    },
    indicator: {
      position: "absolute",
      top: "0",
      left: "0",
      borderRadius: "radius-sm",
      backgroundColor: "color-primary",
      pointerEvents: "none",
      "[data-ready] > &": {
        transition:
          "transform 0.25s cubic-bezier(0.4, 0, 0.2, 1), width 0.25s cubic-bezier(0.4, 0, 0.2, 1), height 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
      },
      "@media (prefers-reduced-motion: reduce)": {
        "[data-ready] > &": { transition: "none" },
      },
    },
    option: {
      position: "relative",
      // With the padding and border of the root it makes the 2.375rem of Input and Select.
      minHeight: "calc(2.375rem - 8px)",
      // Touch screens keep a 44px target.
      "@media (pointer: coarse)": { minHeight: "44px" },
      padding: "0 14px",
      border: "none",
      borderRadius: "radius-sm",
      backgroundColor: "transparent",
      color: "text-secondary",
      fontFamily: "inherit",
      fontSize: "0.875rem",
      fontWeight: "600",
      cursor: "pointer",
      transition:
        "background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease",
      "&:hover:not([aria-pressed=true])": {
        backgroundColor: "color-primary-softer",
        color: "text-primary",
      },
      _focusVisible: {
        outline: "none",
        boxShadow: "focus-ring",
      },
      "&[aria-pressed=true]": {
        backgroundColor: "color-primary",
        color: "text-on-primary",
      },
      // Once the indicator is in place it is the background.
      "[data-ready] > &[aria-pressed=true]": { backgroundColor: "transparent" },
      "@media (max-width: 767.98px)": { flexGrow: 1 },
    },
  },
});
