import { defineSlotRecipe } from "@pandacss/dev";

export const exportButtonRecipe = defineSlotRecipe({
  className: "export-button",
  slots: ["root", "status"],
  base: {
    root: {
      position: "relative",
      display: "inline-flex",
      // Where the page stretches it, the button fills it.
      "& > button": { flexGrow: 1 },
      "&[data-status=busy] svg": {
        animation: "spin 1s linear infinite",
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      },
      "& [aria-disabled=true]": { cursor: "progress" },
    },
    // What the button says while it works, for screen readers.
    status: { srOnly: true },
  },
});
