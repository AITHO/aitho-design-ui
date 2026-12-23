import type { Meta, StoryObj } from "@storybook/react-vite";
import { ExportButton } from "./ExportButton";

const meta = {
  title: "Components/ExportButton",
  component: ExportButton,
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component:
          "Downloads a file. The page says which files or formats it has: one is downloaded with a click, more than one are listed in a menu.",
      },
    },
  },
  tags: ["autodocs"],
  argTypes: {
    options: {
      control: "object",
      description: "What can be exported from here.",
      table: { type: { summary: "ExportOption[]" } },
    },
    onExport: {
      description:
        "Function called with the chosen option. While its promise is pending the button says that the file is being prepared; if it resolves to `true` it says for a moment that the file was downloaded.",
      table: {
        type: { summary: "(value: string) => void | Promise<boolean | void>" },
      },
    },
    label: {
      control: "text",
      description: "Text of the button. With one option its name follows.",
      table: { defaultValue: { summary: "Export" } },
    },
    busyLabel: {
      control: "text",
      description: "Text shown while the file is being prepared.",
      table: { defaultValue: { summary: "Preparing the file" } },
    },
    doneLabel: {
      control: "text",
      description: "Text shown for a moment after the download.",
      table: { defaultValue: { summary: "Downloaded" } },
    },
    variant: {
      control: "select",
      options: ["primary", "outline", "transparent"],
      description: "The color scheme of the button.",
      table: { defaultValue: { summary: "outline" } },
    },
  },
  args: {
    options: [
      { value: "xlsx", label: "Excel", extension: "xlsx" },
      { value: "csv", label: "CSV", extension: "csv" },
    ],
    onExport: () =>
      new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 1500)),
  },
} satisfies Meta<typeof ExportButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const OneFormat: Story = {
  args: { options: [{ value: "xlsx", label: "Excel", extension: "xlsx" }] },
};

export const DifferentFiles: Story = {
  args: {
    options: [
      { value: "payroll", label: "Payroll file", extension: "txt" },
      { value: "hours", label: "Hours", extension: "xlsx" },
      { value: "leave", label: "Leave report", extension: "pdf" },
    ],
  },
};
