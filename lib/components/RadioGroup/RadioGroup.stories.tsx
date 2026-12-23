import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { RadioGroup } from "./RadioGroup";

const meta = {
  title: "Components/RadioGroup",
  component: RadioGroup,
  parameters: {
    docs: {
      description: {
        component:
          "A question with a few answers, all in sight, of which only one can be chosen.",
      },
    },
  },
  tags: ["autodocs"],
  argTypes: {
    label: {
      control: "text",
      description: "Question the options answer, shown above them.",
    },
    options: {
      control: "object",
      description: "Options to choose from, in the order they are shown.",
      table: { type: { summary: "RadioGroupOption[]" } },
    },
    value: { control: false, description: "Value of the chosen option." },
    onChange: {
      description:
        "Function called with the value of the option the user chooses.",
      table: { type: { summary: "(value: string) => void" } },
    },
    disabled: {
      control: "boolean",
      description: "Whether the whole group is disabled.",
      table: { defaultValue: { summary: "false" } },
    },
    layout: {
      control: "radio",
      options: ["horizontal", "vertical"],
      description: "Options in a row or in a column.",
      table: { defaultValue: { summary: "horizontal" } },
    },
  },
  args: {
    label: "Customer",
    options: [
      { value: "registry", label: "Already in the registry" },
      { value: "prospect", label: "New customer" },
    ],
    value: "registry",
    onChange: () => undefined,
  },
  render: (args) => {
    const [value, setValue] = useState(args.value);
    return <RadioGroup {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof RadioGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithDescriptions: Story = {
  args: {
    label: "Application status",
    layout: "vertical",
    options: [
      { value: "on", label: "On", description: "Everyone can use it." },
      {
        value: "scheduled",
        label: "Scheduled maintenance",
        description: "A banner shows when it starts.",
      },
      {
        value: "maintenance",
        label: "In maintenance",
        description: "Only administrators can get in.",
        disabled: true,
      },
    ],
    value: "on",
  },
};
