// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import { handleBack } from "../../platform/backHandlers.ts";
import type { LicenseEntry } from "./licenses.ts";
import { LicensesSheet } from "./LicensesSheet.tsx";

const ENTRIES: LicenseEntry[] = [
  {
    name: "a",
    version: "1.0.0",
    license: "MIT",
    author: "Ann",
    homepage: "https://a.example",
    text: "A license text",
    notice: "A notice text",
  },
  {
    name: "b",
    version: "2.0.0",
    license: "ISC",
    author: null,
    homepage: "https://b.example",
    text: null,
    notice: null,
  },
];

beforeAll(async () => {
  await initI18n("en");
});
afterEach(cleanup);

async function setup() {
  const onClose = vi.fn<() => void>();
  render(
    <LicensesSheet onClose={onClose} load={() => Promise.resolve(ENTRIES)} />,
  );
  const sheet = screen.getByRole("dialog", { name: en.about.licenses });
  await within(sheet).findByRole("button", { name: "a 1.0.0 · MIT" });
  return { sheet, onClose };
}

describe("LicensesSheet", () => {
  it("lists each library with version and license", async () => {
    const { sheet } = await setup();
    expect(
      within(sheet).getByRole("button", { name: "b 2.0.0 · ISC" }),
    ).toBeInTheDocument();
  });

  it("tapping one shows its full text and Back returns to the list", async () => {
    const user = userEvent.setup();
    const { sheet } = await setup();
    await user.click(
      within(sheet).getByRole("button", { name: "a 1.0.0 · MIT" }),
    );
    expect(within(sheet).getByText("A license text")).toBeInTheDocument();
    await user.click(
      within(sheet).getByRole("button", { name: en.about.back }),
    );
    const entry = within(sheet).getByRole("button", { name: "a 1.0.0 · MIT" });
    expect(entry).toHaveFocus();
  });

  it("an entry without text says so and links to its homepage", async () => {
    const user = userEvent.setup();
    const { sheet } = await setup();
    await user.click(
      within(sheet).getByRole("button", { name: "b 2.0.0 · ISC" }),
    );
    expect(within(sheet).getByText(en.about.noText)).toBeInTheDocument();
    expect(
      within(sheet).getByRole("link", { name: new RegExp(en.about.homepage) }),
    ).toHaveAttribute("href", "https://b.example");
  });

  it("shows its notice after the text when present", async () => {
    const user = userEvent.setup();
    const { sheet } = await setup();
    await user.click(
      within(sheet).getByRole("button", { name: "a 1.0.0 · MIT" }),
    );
    const text = within(sheet).getByText("A license text");
    const notice = within(sheet).getByText("A notice text");
    expect(
      text.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("a failed load offers Try again, which loads again", async () => {
    const user = userEvent.setup();
    const load = vi
      .fn<() => Promise<LicenseEntry[]>>()
      .mockRejectedValueOnce(new Error("chunk 404"))
      .mockResolvedValueOnce(ENTRIES);
    render(<LicensesSheet onClose={vi.fn()} load={load} />);
    const sheet = screen.getByRole("dialog", { name: en.about.licenses });
    await user.click(
      await within(sheet).findByRole("button", { name: en.common.retry }),
    );
    expect(
      await within(sheet).findByRole("button", { name: "a 1.0.0 · MIT" }),
    ).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("Close calls onClose", async () => {
    const user = userEvent.setup();
    const { sheet, onClose } = await setup();
    await user.click(
      within(sheet).getByRole("button", { name: en.credits.close }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Android Back in a license goes back to the list, then closes", async () => {
    const user = userEvent.setup();
    const { sheet, onClose } = await setup();
    await user.click(
      within(sheet).getByRole("button", { name: "a 1.0.0 · MIT" }),
    );
    act(() => {
      handleBack();
    });
    expect(
      within(sheet).getByRole("button", { name: "a 1.0.0 · MIT" }),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    act(() => {
      handleBack();
    });
    expect(onClose).toHaveBeenCalledOnce();
  });
});
