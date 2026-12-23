import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SegmentedControl } from "./SegmentedControl";

const OPTIONS = [
  { value: "grid", label: "Grid" },
  { value: "quality", label: "Data quality" },
] as const;

const renderSegmentedControl = () => {
  const onChange = vi.fn();
  render(
    <SegmentedControl
      label="View"
      options={OPTIONS}
      value="grid"
      onChange={onChange}
    />,
  );
  return onChange;
};

describe("SegmentedControl", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("should name the group and mark only the selected option", () => {
    renderSegmentedControl();

    expect(screen.getByRole("group", { name: "View" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Grid", pressed: true }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Data quality", pressed: false }),
    ).toBeInTheDocument();
  });

  it("should call onChange with the value of the chosen option", () => {
    const onChange = renderSegmentedControl();

    fireEvent.click(screen.getByRole("button", { name: "Data quality" }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith("quality");
  });

  it("should slide the background to the new option and follow its size", async () => {
    // jsdom has no layout: the second option starts at 100px and is wider.
    let extra = 0;
    const isSecond = (element: HTMLElement) =>
      element.textContent === "Data quality";
    vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(
      function (this: HTMLElement) {
        return isSecond(this) ? 100 : 3;
      },
    );
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
      function (this: HTMLElement) {
        return (isSecond(this) ? 120 : 80) + extra;
      },
    );
    let resize: () => void = vi.fn();
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = observe;
        disconnect = disconnect;
        constructor(callback: () => void) {
          resize = callback;
        }
      },
    );
    const props = { label: "View", options: OPTIONS, onChange: vi.fn() };
    const { rerender, unmount } = render(
      <SegmentedControl {...props} value="grid" />,
    );
    const indicator = screen.getByTestId("segmented-control-indicator");

    expect(indicator.style.width).toBe("80px");
    expect(indicator.style.transform).toBe("translate(3px, 0px)");
    // The first position is taken without sliding; later changes slide.
    const root = screen.getByRole("group", { name: "View" });
    expect(root).not.toHaveAttribute("data-ready");
    await waitFor(() => expect(root).toHaveAttribute("data-ready"));
    // A narrower row wraps the options without resizing them.
    expect(observe).toHaveBeenCalledWith(root);

    rerender(<SegmentedControl {...props} value="quality" />);
    expect(indicator.style.width).toBe("120px");
    expect(indicator.style.transform).toBe("translate(100px, 0px)");

    extra = 10;
    resize();
    expect(indicator.style.width).toBe("130px");

    disconnect.mockClear();
    unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  });
});
