import { defineSlotRecipe } from "@pandacss/dev";

export const errorStateRecipe = defineSlotRecipe({
  className: "error-state",
  slots: ["root"],
  base: {
    root: {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      color: "text-primary",
      fontSize: "0.875rem",
      fontWeight: "600",
    },
  },
  variants: {
    layout: {
      block: {
        root: {
          flexDirection: "column",
          padding: "1.5rem 1rem",
          border: "1px solid",
          borderColor: "border-color",
          borderRadius: "radius-lg",
          backgroundColor: "background-secondary",
          textAlign: "center",
        },
      },
      inline: {
        root: { flexWrap: "wrap", color: "color-error" },
      },
    },
  },
  defaultVariants: { layout: "block" },
});
