import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ISSUES_URL, PRIVACY, privacyMarkdown } from "./privacy.ts";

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
});
