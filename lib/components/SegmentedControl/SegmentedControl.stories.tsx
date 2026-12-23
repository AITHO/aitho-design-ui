import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { SegmentedControl } from "./SegmentedControl";

const meta = {
  title: "Components/SegmentedControl",
  component: SegmentedControl,
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component:
          "A row of options of which one is always selected, to switch between views of the same content. The background of the selected option slides to the next one.",
      },
    },
  },
  tags: ["autodocs"],
  argTypes: {
    label: {
      control: "text",
      description: "Accessible name of the group of options.",
    },
    options: {
      control: "object",
      description: "Options to choose from, in the order they are shown.",
      table: { type: { summary: "SegmentedControlOption[]" } },
    },
    value: {
      control: false,
      description: "Value of the selected option.",
    },
    onChange: {
      description:
        "Function called with the value of the option the user chooses.",
      table: { type: { summary: "(value: string) => void" } },
    },
  },
  args: {
    label: "View",
    options: [
      { value: "grid", label: "Grid" },
      { value: "orders", label: "Order book" },
      { value: "progress", label: "Progress" },
      { value: "quality", label: "Data quality" },
    ],
    value: "grid",
    onChange: () => undefined,
  },
  render: (args) => {
    const [value, setValue] = useState(args.value);
    return <SegmentedControl {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof SegmentedControl>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div style={{ maxWidth: "16rem" }}>
        <Story />
      </div>
    ),
  ],
};
