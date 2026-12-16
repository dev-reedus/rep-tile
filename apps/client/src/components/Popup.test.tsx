// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { handleBack } from "../platform/backHandlers.ts";
import { Menu } from "./Popup.tsx";

function Harness({ onPick = vi.fn<() => void>() }: { onPick?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Open
      </button>
      <button type="button">Behind</button>
      {open && (
        <Menu
          label="Things"
          onClose={() => {
            setOpen(false);
          }}
          entries={[
            { kind: "item", label: "First", disabled: true, onSelect: onPick },
            { kind: "item", label: "Second", onSelect: onPick },
            { kind: "radio", label: "Third", checked: true, onSelect: onPick },
          ]}
        />
      )}
    </>
  );
}

const open = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Open" }));
};

describe("Menu", () => {
  it("is a labelled modal dialog holding the menu", async () => {
    render(<Harness />);
    await open();
    const dialog = screen.getByRole("dialog", { name: "Things" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("menu", { name: "Things" })).toBeInTheDocument();
  });

  it("starts on the first enabled item; arrows, Home and End move between enabled items", async () => {
    render(<Harness />);
    await open();
    expect(screen.getByRole("menuitem", { name: "Second" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitemradio", { name: "Third" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Second" })).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}");
    expect(screen.getByRole("menuitemradio", { name: "Third" })).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("menuitem", { name: "Second" })).toHaveFocus();
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("menuitemradio", { name: "Third" })).toHaveFocus();
  });

  it("Tab stays inside", async () => {
    render(<Harness />);
    await open();
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByRole("dialog")).toContainElement(
      document.activeElement as HTMLElement,
    );
  });

  it("Escape closes and focus returns to the button that opened it", async () => {
    render(<Harness />);
    await open();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Open" })).toHaveFocus();
  });

  it("choosing an item closes and returns focus", async () => {
    const onPick = vi.fn<() => void>();
    render(<Harness onPick={onPick} />);
    await open();
    await userEvent.keyboard("{Enter}");
    expect(onPick).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Open" })).toHaveFocus();
  });

  it("Android Back closes the open menu", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    act(() => {
      handleBack();
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
