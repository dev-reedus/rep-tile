import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { ISSUES_URL, linkParts, PRIVACY, privacyMarkdown } from "./privacy.ts";

const repo = join(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const file = join(repo, "PRIVACY.md");

describe("privacy policy", () => {
  it("PRIVACY.md matches the in-app policy", () => {
    const md = existsSync(file) ? readFileSync(file, "utf8") : "";
    expect(md, "update PRIVACY.md from privacy.ts").toBe(privacyMarkdown());
  });

  it("both languages have the same sections", () => {
    expect(PRIVACY.it.sections.length).toBe(PRIVACY.en.sections.length);
    PRIVACY.en.sections.forEach((s, i) => {
      expect(PRIVACY.it.sections[i]?.paragraphs.length, s.heading).toBe(
        s.paragraphs.length,
      );
    });
  });

  it("no email address", () => {
    expect(privacyMarkdown()).not.toMatch(/[a-z0-9._-]+@[a-z0-9-]+\./i);
  });

  it("links the issues page for contact", () => {
    expect(ISSUES_URL).toBe("https://github.com/dev-reedus/rep-tile/issues");
    expect(privacyMarkdown()).toContain(ISSUES_URL);
  });

  it("covers system backups, safety copies, the web version and vibration in both languages", () => {
    const text = (lang: "en" | "it") =>
      PRIVACY[lang].sections.flatMap((x) => x.paragraphs).join(" ");
    for (const word of ["iCloud", "Google", "Documents", "Downloads"]) {
      expect(text("en"), word).toContain(word);
      expect(text("it"), word).toContain(word);
    }
    expect(text("en")).toMatch(/safety copy/);
    expect(text("it")).toMatch(/copia di sicurezza/);
    expect(text("en")).toMatch(/no public web version/);
    expect(text("it")).toMatch(/nessuna versione web pubblica/);
    expect(text("en")).toMatch(/vibrat/);
    expect(text("it")).toMatch(/vibra/);
  });

  it("links stop before trailing punctuation", () => {
    expect(linkParts(`See ${ISSUES_URL}. Thanks`)).toEqual([
      { text: "See " },
      { text: ISSUES_URL, url: ISSUES_URL },
      { text: ". Thanks" },
    ]);
    expect(linkParts("No links here")).toEqual([{ text: "No links here" }]);
  });

  it("the date changes whenever the text does", () => {
    const undated = privacyMarkdown().replaceAll(PRIVACY.updated, "");
    const hash = createHash("sha256")
      .update(undated)
      .digest("hex")
      .slice(0, 12);
    // Changed the policy? Set PRIVACY.updated to today, then update this pin.
    expect(`${PRIVACY.updated} ${hash}`).toBe(PINNED);
  });
});

const PINNED = "2026-12-17 98c43f447f53";
