import { defineSlotRecipe } from "@pandacss/dev";

export const radioGroupRecipe = defineSlotRecipe({
  className: "radio-group",
  slots: [
    "root",
    "legend",
    "options",
    "option",
    "radio",
    "text",
    "description",
  ],
  base: {
    root: {
      // A <fieldset>: no browser margin, padding, border or min-width.
      margin: 0,
      padding: 0,
      border: "none",
      minWidth: 0,
      color: "text-primary",
      fontSize: "0.875rem",
    },
    legend: {
      padding: 0,
      marginBottom: "8px",
      fontWeight: "600",
    },
    options: { display: "flex" },
    option: {
      display: "flex",
      alignItems: "flex-start",
      gap: "8px",
      // Touch screens keep a 44px target.
      "@media (pointer: coarse)": { minHeight: "44px", paddingBlock: "11px" },
      cursor: "pointer",
      "&:has(:disabled)": { opacity: 0.45, cursor: "not-allowed" },
    },
    radio: {
      appearance: "none",
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: "18px",
      height: "18px",
      margin: "1px 0 0",
      border: "1.5px solid",
      borderColor: "grey-light",
      borderRadius: "50%",
      backgroundColor: "background-primary",
      cursor: "inherit",
      transition: "border-color 0.15s ease, box-shadow 0.15s ease",
      _before: {
        content: '""',
        width: "10px",
        height: "10px",
        borderRadius: "50%",
        backgroundColor: "color-primary",
        transform: "scale(0)",
        transition: "transform 0.15s ease",
        "@media (prefers-reduced-motion: reduce)": { transition: "none" },
      },
      "&:hover:not(:disabled), &:checked": { borderColor: "color-primary" },
      "&:checked::before": { transform: "scale(1)" },
      _focusVisible: { outline: "none", boxShadow: "focus-ring" },
      // Forced colors drop the backgrounds: the browser's own radio stays readable.
      "@media (forced-colors: active)": {
        appearance: "auto",
        _before: { display: "none" },
      },
    },
    text: {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      minWidth: 0,
      lineHeight: "20px",
    },
    description: { color: "text-secondary", fontSize: "0.8125rem" },
  },
  variants: {
    layout: {
      horizontal: { options: { flexWrap: "wrap", gap: "8px 20px" } },
      vertical: { options: { flexDirection: "column", gap: "12px" } },
    },
  },
  defaultVariants: { layout: "horizontal" },
});
