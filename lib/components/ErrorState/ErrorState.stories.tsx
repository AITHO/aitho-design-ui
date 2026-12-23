import type { Meta, StoryObj } from "@storybook/react-vite";
import { ErrorState } from "./ErrorState";

const meta = {
  title: "Components/ErrorState",
  component: ErrorState,
  parameters: {
    docs: {
      description: {
        component:
          "Says that something could not be loaded and lets the user try again.",
      },
    },
  },
  tags: ["autodocs"],
  argTypes: {
    message: {
      control: "text",
      description: "What could not be loaded or done.",
    },
    onRetry: {
      description: "Function called by the button that tries again.",
      table: { type: { summary: "() => void" } },
    },
    retryLabel: {
      control: "text",
      description: "Text of the button.",
      table: { defaultValue: { summary: "Retry" } },
    },
    retrying: {
      control: "boolean",
      description: "Turns the button off while the new attempt is running.",
      table: { defaultValue: { summary: "false" } },
    },
    layout: {
      control: "radio",
      options: ["block", "inline"],
      description:
        "`block` takes the place of the missing content, `inline` is a row next to other content.",
      table: { defaultValue: { summary: "block" } },
    },
  },
  args: {
    message: "The projects could not be loaded.",
    onRetry: () => undefined,
  },
} satisfies Meta<typeof ErrorState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Inline: Story = { args: { layout: "inline" } };
