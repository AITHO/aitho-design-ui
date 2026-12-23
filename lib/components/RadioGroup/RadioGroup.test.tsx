import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RadioGroup } from "./RadioGroup";

const options = [
  { value: "on", label: "On" },
  { value: "switched off", label: "Off", description: "Nobody can sign in" },
  { value: "later", label: "Later", disabled: true },
];

describe("RadioGroup", () => {
  it("should name the group and its options, and mark the chosen one", () => {
    render(
      <RadioGroup
        label="Status"
        options={options}
        value="on"
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByRole("group", { name: "Status" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "On" })).toBeChecked();
    expect(
      screen.getByRole("radio", { name: "Off" }),
    ).toHaveAccessibleDescription("Nobody can sign in");
    expect(screen.getByRole("radio", { name: "Later" })).toBeDisabled();
  });

  it("should give the value of the option clicked, also on its explanation", () => {
    const onChange = vi.fn();
    render(
      <RadioGroup
        label="Status"
        options={options}
        value="on"
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByText("Nobody can sign in"));

    expect(onChange).toHaveBeenCalledWith("switched off");
  });
});
