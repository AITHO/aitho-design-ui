import * as ToastPrimitive from "@radix-ui/react-toast";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { act, StrictMode } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { Toast } from "../Toast/Toast";
import { BottomSheet, BottomSheetProps } from "./BottomSheet";

const renderBottomSheet = (props: Partial<BottomSheetProps> = {}) => {
  const onClose = vi.fn();

  const defaultProps: BottomSheetProps = {
    isOpen: true,
    onClose,
    title: "Sheet title",
    children: <div>Sheet content</div>,
    ...props,
  };

  const utils = render(<BottomSheet {...defaultProps} />);

  return { ...utils, onClose };
};

describe("BottomSheet", () => {
  it("should render title, content and close button when open", () => {
    renderBottomSheet();

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Sheet title")).toBeInTheDocument();
    expect(screen.getByText("Sheet content")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("should render nothing when closed", () => {
    renderBottomSheet({ isOpen: false });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("should call onClose when the close button is clicked", () => {
    const { onClose } = renderBottomSheet({ closeAriaLabel: "Dismiss" });

    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("should hide the close button when showCloseButton is false", () => {
    renderBottomSheet({ showCloseButton: false });

    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("should call onClose when the overlay is clicked", () => {
    const { onClose } = renderBottomSheet();

    const overlay = screen.getByRole("dialog")
      .previousElementSibling as HTMLElement;
    fireEvent.click(overlay);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("should call onClose when Escape is pressed", () => {
    const { onClose } = renderBottomSheet();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("should call onClose on swipe down beyond the threshold", () => {
    const { onClose } = renderBottomSheet();

    const grabberRow = screen.getByTestId("bottom-sheet-grabber");
    fireEvent.touchStart(grabberRow, { touches: [{ clientY: 100 }] });
    fireEvent.touchEnd(grabberRow, { changedTouches: [{ clientY: 300 }] });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("should not call onClose on a short swipe", () => {
    const { onClose } = renderBottomSheet();

    const grabberRow = screen.getByTestId("bottom-sheet-grabber");
    fireEvent.touchStart(grabberRow, { touches: [{ clientY: 100 }] });
    fireEvent.touchEnd(grabberRow, { changedTouches: [{ clientY: 130 }] });

    expect(onClose).not.toHaveBeenCalled();
  });

  it("should lock body scroll while open and restore it on close", () => {
    const { unmount } = renderBottomSheet();

    expect(document.body.style.overflow).toBe("hidden");

    unmount();

    expect(document.body.style.overflow).toBe("");
  });

  it("should render a custom header instead of the default title row", () => {
    renderBottomSheet({ header: <div>Custom header</div> });

    expect(screen.getByText("Custom header")).toBeInTheDocument();
    expect(screen.queryByText("Sheet title")).toBeNull();
  });

  it("should render the footer content", () => {
    renderBottomSheet({ footer: <button type="button">Save</button> });

    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("should not render the grabber in fullScreen mode", () => {
    renderBottomSheet({ fullScreen: true });

    expect(screen.queryByTestId("bottom-sheet-grabber")).toBeNull();
  });

  it("should make the rest of the page inert, and put it back as it was", () => {
    const app = document.createElement("main");
    const alreadyInert = document.createElement("aside");
    alreadyInert.setAttribute("inert", "");
    document.body.append(app, alreadyInert);
    const { unmount } = renderBottomSheet();

    expect(app).toHaveAttribute("inert");

    unmount();
    expect(app).not.toHaveAttribute("inert");
    expect(alreadyInert).toHaveAttribute("inert");
    app.remove();
    alreadyInert.remove();
  });

  it("should leave only the top sheet reachable, and unlock the page after the last one closes", () => {
    const appRoot = document.createElement("div");
    appRoot.id = "root";
    document.body.appendChild(appRoot);
    const form = renderBottomSheet({ children: "Form" });
    const notice = renderBottomSheet({ children: "Notice" });

    expect(screen.getByText("Form").closest("[inert]")).not.toBeNull();
    expect(screen.getByText("Notice").closest("[inert]")).toBeNull();

    notice.unmount();
    expect(screen.getByText("Form").closest("[inert]")).toBeNull();
    expect(appRoot).toHaveAttribute("inert");
    expect(document.body.style.overflow).toBe("hidden");

    form.unmount();
    expect(appRoot).not.toHaveAttribute("inert");
    expect(document.body.style.overflow).toBe("");
    appRoot.remove();
  });

  it("should let a toast shown over it be announced", () => {
    const app = (isSaved: boolean) => (
      <ToastPrimitive.Provider>
        {isSaved && <Toast open title="Saved" />}
        <ToastPrimitive.Viewport />
      </ToastPrimitive.Provider>
    );
    const { container, rerender } = render(app(false));
    renderBottomSheet();
    rerender(app(true));

    expect(container).toHaveAttribute("inert");
    expect(screen.getByRole("status").closest("[inert]")).toBeNull();
  });

  it("should keep the page locked when the sheet underneath closes first, then give the focus back to the page", () => {
    const trigger = document.createElement("button");
    document.body.appendChild(trigger);
    trigger.focus();
    const form = renderBottomSheet({
      children: <button type="button">Show the notice</button>,
    });
    screen.getByRole("button", { name: "Show the notice" }).focus();
    const notice = renderBottomSheet({ children: "Notice" });

    form.unmount();
    expect(document.body.style.overflow).toBe("hidden");
    expect(trigger).toHaveAttribute("inert");

    notice.unmount();
    expect(document.body.style.overflow).toBe("");
    expect(trigger).not.toHaveAttribute("inert");
    expect(trigger).toHaveFocus();
    trigger.remove();
  });

  it("should hydrate an initially open sheet without mismatch and restore focus and scroll", async () => {
    const previousOverflow = document.body.style.overflow;
    let trigger: HTMLButtonElement | undefined;
    let container: HTMLDivElement | undefined;
    let root: Root | undefined;
    try {
      document.body.style.overflow = "auto";
      trigger = document.createElement("button");
      trigger.textContent = "Open sheet";
      document.body.appendChild(trigger);
      trigger.focus();

      const ui = (
        <BottomSheet isOpen onClose={vi.fn()} title="Sheet title">
          <div>Sheet content</div>
        </BottomSheet>
      );
      const hydrationContainer = document.createElement("div");
      container = hydrationContainer;
      hydrationContainer.innerHTML = renderToString(ui);
      document.body.appendChild(hydrationContainer);
      const onRecoverableError = vi.fn();

      expect(hydrationContainer.innerHTML).toBe("");

      await act(async () => {
        root = hydrateRoot(hydrationContainer, ui, { onRecoverableError });
      });

      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByRole("dialog")).toHaveFocus();
      expect(document.body.style.overflow).toBe("hidden");

      const hydratedRoot = root;
      await act(async () => hydratedRoot?.unmount());
      root = undefined;

      expect(trigger).toHaveFocus();
      expect(document.body.style.overflow).toBe("auto");
    } finally {
      // hydrateRoot is not tracked by Testing Library's automatic cleanup.
      act(() => root?.unmount());
      container?.remove();
      trigger?.remove();
      document.body.style.overflow = previousOverflow;
    }
  });

  it("should restore trigger focus and body scroll after StrictMode effect cleanup", () => {
    const previousOverflow = document.body.style.overflow;
    let trigger: HTMLButtonElement | undefined;
    let unmount: (() => void) | undefined;
    let isUnmounted = false;
    try {
      document.body.style.overflow = "auto";
      trigger = document.createElement("button");
      trigger.textContent = "Open sheet";
      document.body.appendChild(trigger);
      trigger.focus();

      unmount = render(
        <StrictMode>
          <BottomSheet isOpen onClose={vi.fn()} title="Sheet title">
            <div>Sheet content</div>
          </BottomSheet>
        </StrictMode>,
      ).unmount;

      expect(screen.getByRole("dialog")).toHaveFocus();
      expect(document.body.style.overflow).toBe("hidden");

      unmount();
      isUnmounted = true;

      expect(trigger).toHaveFocus();
      expect(document.body.style.overflow).toBe("auto");
    } finally {
      if (!isUnmounted) unmount?.();
      trigger?.remove();
      document.body.style.overflow = previousOverflow;
    }
  });
});
