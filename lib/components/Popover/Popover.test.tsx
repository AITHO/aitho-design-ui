import "@testing-library/jest-dom";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Popover } from "./Popover";

const renderPopover = (props = {}) => {
  return render(<Popover trigger={<div>Click me</div>} {...props} />);
};

describe("Popover", () => {
  it("should render the trigger button with the correct text", () => {
    renderPopover();
    expect(screen.getByText("Click me")).toBeInTheDocument();
  });

  it("should show the close button unless it is turned off", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
    const { rerender } = renderPopover({ open: true });
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();

    rerender(
      <Popover trigger={<div>Click me</div>} open showCloseButton={false} />,
    );
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });
});
