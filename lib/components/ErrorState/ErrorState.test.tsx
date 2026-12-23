import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ErrorState } from "./ErrorState";

describe("ErrorState", () => {
  it("should announce the message and try again on click", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <ErrorState message="Projects not loaded" onRetry={onRetry} />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Projects not loaded");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <ErrorState message="Projects not loaded" onRetry={onRetry} retrying />,
    );
    expect(screen.getByRole("button", { name: "Retry" })).toBeDisabled();
  });

  it("should have no button when there is nothing to try again", () => {
    render(<ErrorState message="Projects not loaded" layout="inline" />);

    expect(screen.queryByRole("button")).toBeNull();
  });
});
