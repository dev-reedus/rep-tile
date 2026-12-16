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

  it("locked offers Try again and is announced", async () => {
    const onRetry = vi.fn();
    render(
      <BootScreen
        state={{ status: "locked" }}
        onRetry={onRetry}
        onReload={noop}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(en.boot.locked);
    await userEvent.click(
      screen.getByRole("button", { name: en.common.retry }),
    );
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("error is an alert and shows the error detail", () => {
    render(
      <BootScreen
        state={{
          status: "error",
          error: new Error("disk full"),
          newerSchema: false,
        }}
        onRetry={noop}
        onReload={noop}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(en.boot.error);
    expect(screen.getByText("Error: disk full")).toBeInTheDocument();
  });

  it("newer schema on a phone says to update from the store, no reload", () => {
    render(
      <BootScreen
        state={{ status: "error", error: new Error("x"), newerSchema: true }}
        native
        onRetry={noop}
        onReload={noop}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.boot.newerSchemaNative,
    );
    expect(screen.queryByRole("button", { name: en.boot.reload })).toBeNull();
  });

  it("newer schema after a reload that didn't help explains closing every tab", () => {
    render(
      <BootScreen
        state={{ status: "error", error: new Error("x"), newerSchema: true }}
        reloadTried
        onRetry={noop}
        onReload={noop}
      />,
    );
    expect(screen.getByText(en.boot.newerSchemaStuck)).toBeInTheDocument();
  });
});
