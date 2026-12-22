// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../i18n/en.json";
import it_ from "../../i18n/it.json";
import { initI18n } from "../../i18n/i18n.ts";
import { REPO_URL, PRIVACY } from "./privacy.ts";
import { PrivacySheet } from "./PrivacySheet.tsx";

afterEach(cleanup);

describe("PrivacySheet", () => {
  it("shows the English policy with its date", async () => {
    await initI18n("en");
    render(<PrivacySheet onClose={vi.fn()} />);
    const sheet = screen.getByRole("dialog", { name: en.about.privacy });
    for (const s of PRIVACY.en.sections)
      expect(
        within(sheet).getByRole("heading", { name: s.heading }),
      ).toBeInTheDocument();
    expect(
      within(sheet).getByText(`Last updated: ${PRIVACY.updated}`),
    ).toBeInTheDocument();
  });

  it("shows the Italian policy in Italian", async () => {
    await initI18n("it");
    render(<PrivacySheet onClose={vi.fn()} />);
    const sheet = screen.getByRole("dialog", { name: it_.about.privacy });
    expect(
      within(sheet).getByRole("heading", {
        name: PRIVACY.it.sections[0]?.heading,
      }),
    ).toBeInTheDocument();
  });

  it("the repository link opens in the browser", async () => {
    await initI18n("en");
    render(<PrivacySheet onClose={vi.fn()} />);
    for (const address of ["privacy@reedus.dev", "support@reedus.dev"]) {
      expect(screen.getByText(address)).toHaveAttribute(
        "href",
        "mailto:" + address,
      );
    }
    const link = screen
      .getAllByRole("link")
      .find((a) => a.getAttribute("href") === REPO_URL);
    expect(link).toHaveAttribute("target", "_blank");
  });
});
