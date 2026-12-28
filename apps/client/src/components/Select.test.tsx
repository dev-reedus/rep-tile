// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { handleBack } from "../platform/backHandlers.ts";
import { act } from "@testing-library/react";
import { Popup } from "./Popup.tsx";
import { Select } from "./Select.tsx";

const options = [
  { value: "barbell", label: "Barbell" },
  { value: "band", label: "Band" },
  { value: "cable", label: "Cable" },
] as const;
type Value = (typeof options)[number]["value"];

function setup(initial: Value | "" = "") {
  const onChange = vi.fn<(v: Value) => void>();
  const onClose = vi.fn<() => void>();
  function Host() {
    const [value, setValue] = useState<Value | "">(initial);
    return (
      <Popup label="Sheet" onClose={onClose}>
        <Select
          label="Equipment"
          placeholder="Choose…"
          value={value}
          options={options}
          onChange={(v) => {
            onChange(v);
            setValue(v);
          }}
        />
        <button type="button">Next</button>
      </Popup>
    );
  }
  render(<Host />);
  const box = screen.getByRole("combobox", { name: "Equipment" });
  const highlighted = () =>
    document.getElementById(box.getAttribute("aria-activedescendant") ?? "")
      ?.textContent;
  return { box, onChange, onClose, highlighted };
}

describe("Select", () => {
  it("shows the placeholder, then the picked option", async () => {
    const { box, onChange } = setup();
    expect(box).toHaveTextContent("Choose…");
    await userEvent.click(box);
    expect(box).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("option", { name: "Cable" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("cable");
    expect(box).toHaveTextContent("Cable");
    expect(box).toHaveFocus();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("opens on the selected option and works with the keyboard", async () => {
    const { box, onChange, highlighted } = setup("band");
    box.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("option", { selected: true })).toHaveTextContent(
      "Band",
    );
    expect(highlighted()).toContain("Band");
    await userEvent.keyboard("{End}{ArrowDown}");
    expect(highlighted()).toContain("Cable");
    await userEvent.keyboard("{Home}{Enter}");
    expect(onChange).toHaveBeenCalledExactlyOnceWith("barbell");
    expect(screen.queryByRole("listbox")).toBeNull();
    await userEvent.keyboard(" ");
    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("typing finds an option", async () => {
    const { box, highlighted } = setup("cable");
    box.focus();
    await userEvent.keyboard("{Enter}ban");
    expect(highlighted()).toContain("Band");
  });

  it("Escape, Back and a tap outside close only the list", async () => {
    const { box, onChange, onClose } = setup("band");
    await userEvent.click(box);
    await userEvent.keyboard("{ArrowDown}{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    await userEvent.click(box);
    act(() => {
      handleBack();
    });
    expect(screen.queryByRole("listbox")).toBeNull();
    await userEvent.click(box);
    await userEvent.click(
      screen.getByRole("listbox").parentElement as HTMLElement,
    );
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("Tab closes the list and moves on", async () => {
    const { box } = setup();
    await userEvent.click(box);
    await userEvent.tab();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Next" })).toHaveFocus();
  });
});
