// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import { initI18n } from "../i18n/i18n.ts";
import { EmptyState } from "./EmptyState.tsx";

beforeAll(async () => {
  await initI18n("en");
});

describe("EmptyState", () => {
  it("the gecko is decoration: screen readers hear only the message", () => {
    render(<EmptyState title="Nothing yet" body="Start a workout." />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Nothing yet" }),
    ).toBeInTheDocument();
  });
});
