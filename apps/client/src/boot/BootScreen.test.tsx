// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { initI18n } from "../i18n/i18n.ts";
import en from "../i18n/en.json";
import { BootScreen } from "./BootScreen.tsx";

beforeAll(async () => {
  await initI18n("en");
});

const noop = () => undefined;

describe("BootScreen", () => {
  it("opening shows the gecko", () => {
    render(
      <BootScreen
        state={{ status: "opening" }}
        onRetry={noop}
        onReload={noop}
      />,
    );
    expect(
      screen.getByRole("img", { name: en.gecko.label }),
    ).toBeInTheDocument();
  });

  it("locked explains the other tab", () => {
    render(
      <BootScreen
        state={{ status: "locked" }}
        onRetry={noop}
        onReload={noop}
      />,
    );
    expect(screen.getByText(en.boot.locked)).toBeInTheDocument();
  });

  it("error offers Try again", async () => {
    const onRetry = vi.fn();
    render(
      <BootScreen
        state={{ status: "error", error: new Error("x"), newerSchema: false }}
        onRetry={onRetry}
        onReload={noop}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.common.retry }),
    );
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("newer schema offers Reload to update", async () => {
    const onReload = vi.fn();
    render(
      <BootScreen
        state={{ status: "error", error: new Error("x"), newerSchema: true }}
        onRetry={noop}
        onReload={onReload}
      />,
    );
    expect(screen.getByText(en.boot.newerSchema)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: en.boot.reload }));
    expect(onReload).toHaveBeenCalledOnce();
  });
});
