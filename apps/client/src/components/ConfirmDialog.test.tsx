// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { handleBack } from "../platform/backHandlers.ts";
import { ConfirmDialog } from "./ConfirmDialog.tsx";

function Harness({ onConfirm = vi.fn() }: { onConfirm?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Delete
      </button>
      {open && (
        <ConfirmDialog
          title="Delete it?"
          body="This can't be undone."
          confirmLabel="Delete for good"
          cancelLabel="Keep"
          onConfirm={onConfirm}
          onCancel={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

async function open() {
  render(<Harness />);
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  return screen.getByRole("dialog", { name: "Delete it?" });
}

describe("ConfirmDialog", () => {
  it("starts on Cancel; Tab and Shift+Tab stay on its two buttons", async () => {
    await open();
    const keep = screen.getByRole("button", { name: "Keep" });
    const sure = screen.getByRole("button", { name: "Delete for good" });
    expect(keep).toHaveFocus();
    await userEvent.tab();
    expect(sure).toHaveFocus();
    await userEvent.tab();
    expect(keep).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(sure).toHaveFocus();
  });

  it("Escape cancels and focus returns to the button that opened it", async () => {
    await open();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Delete" })).toHaveFocus();
  });

  it("tapping outside cancels", async () => {
    await open();
    await userEvent.click(screen.getByTestId("confirm-backdrop"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Android Back cancels", async () => {
    await open();
    act(() => {
      handleBack();
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
