import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExportButton } from "./ExportButton";

const excel = { value: "xlsx", label: "Excel", extension: "xlsx" };
const pdf = { value: "pdf", label: "Monthly report", extension: "pdf" };

const openMenu = () =>
  fireEvent.keyDown(screen.getByRole("button", { name: "Export" }), {
    key: "Enter",
  });

describe("ExportButton", () => {
  afterEach(() => vi.useRealTimers());

  it("should export the only option with a click, and say how it is going", async () => {
    vi.useFakeTimers();
    let finish: (isDownloaded: boolean) => void = vi.fn();
    const onExport = vi.fn(
      () => new Promise<boolean>((resolve) => (finish = resolve)),
    );
    render(<ExportButton options={[excel]} onExport={onExport} />);

    fireEvent.click(screen.getByRole("button", { name: "Export Excel" }));
    fireEvent.click(screen.getByRole("button"));

    expect(onExport).toHaveBeenCalledTimes(1);
    expect(onExport).toHaveBeenCalledWith("xlsx");
    expect(screen.getByRole("status")).toHaveTextContent("Preparing the file");

    await act(async () => finish(true));
    expect(screen.getByRole("status")).toHaveTextContent("Downloaded");

    act(() => vi.advanceTimersByTime(2000));
    expect(
      screen.getByRole("button", { name: "Export Excel" }),
    ).toBeInTheDocument();
  });

  it("should list the options in a menu when there are more", () => {
    const onExport = vi.fn();
    render(<ExportButton options={[excel, pdf]} onExport={onExport} />);

    openMenu();
    expect(screen.getAllByRole("menuitem")).toHaveLength(2);
    fireEvent.click(screen.getByRole("menuitem", { name: /Monthly report/ }));

    expect(onExport).toHaveBeenCalledWith("pdf");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("should keep the menu closed once the file is ready, and export again", async () => {
    const onExport = vi.fn(() => Promise.resolve(true));
    render(
      <ExportButton
        options={[excel, { value: "csv", label: "CSV", extension: "csv" }]}
        onExport={onExport}
      />,
    );
    const exportFile = (name: RegExp) => {
      fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
      fireEvent.click(screen.getByRole("menuitem", { name }));
    };

    exportFile(/Excel/);
    await screen.findAllByText("Downloaded");
    expect(screen.queryByRole("menu")).toBeNull();

    exportFile(/CSV/);
    expect(onExport).toHaveBeenLastCalledWith("csv");
  });

  it.each([
    [
      "throws",
      () => {
        throw new Error("offline");
      },
    ],
    ["rejects", () => Promise.reject(new Error("offline"))],
  ])(
    "should go back to its label when the export %s",
    async (_how, onExport) => {
      const logged = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      render(<ExportButton options={[excel]} onExport={onExport} />);

      fireEvent.click(screen.getByRole("button"));

      await waitFor(() =>
        expect(logged).toHaveBeenCalledWith(new Error("offline")),
      );
      await waitFor(() =>
        expect(screen.getByRole("button")).toHaveAccessibleName("Export Excel"),
      );
      logged.mockRestore();
    },
  );

  it("should not show up without anything to export", () => {
    const { container } = render(
      <ExportButton options={[]} onExport={vi.fn()} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("should not say that a failed file was downloaded", async () => {
    const onExport = vi.fn(() => Promise.resolve(false));
    render(<ExportButton options={[excel]} onExport={onExport} />);

    fireEvent.click(screen.getByRole("button"));

    expect(screen.getByRole("status")).not.toBeEmptyDOMElement();
    await waitFor(() =>
      expect(screen.getByRole("status")).toBeEmptyDOMElement(),
    );
    expect(screen.getByRole("button")).toHaveAccessibleName("Export Excel");
  });
});
