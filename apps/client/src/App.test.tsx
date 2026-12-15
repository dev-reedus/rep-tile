// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { describe, expect, it } from "vitest";
import { nodeConnection } from "./db/test/node-connection.ts";
import en from "./i18n/en.json";
import { App } from "./App.tsx";
import { useDb, useDbAction } from "./db/react/hooks.ts";

const ok = () => Promise.resolve(true);

/** Like Web Locks: a second request from anyone is refused. */
function exclusiveLock(): () => Promise<boolean> {
  let held = false;
  return () => {
    if (held) return Promise.resolve(false);
    held = true;
    return Promise.resolve(true);
  };
}

describe("App", () => {
  it("renders the app once the database is ready", async () => {
    render(
      <App
        bootDeps={{
          lock: ok,
          connect: () => Promise.resolve(nodeConnection()),
          persist: ok,
        }}
      >
        <p>ready</p>
      </App>,
    );
    expect(await screen.findByText("ready")).toBeInTheDocument();
    expect(screen.getByTestId("app-root")).toBeInTheDocument();
  });

  it("shows the locked screen instead of the app", async () => {
    render(
      <App
        bootDeps={{
          lock: () => Promise.resolve(false),
          connect: () => Promise.reject(new Error("unused")),
          persist: ok,
        }}
      >
        <p>ready</p>
      </App>,
    );
    expect(await screen.findByText(en.boot.locked)).toBeInTheDocument();
    expect(screen.queryByText("ready")).toBeNull();
  });

  it("StrictMode's double effect run does not lock itself out", async () => {
    const lock = exclusiveLock();
    render(
      <StrictMode>
        <App
          bootDeps={{
            lock,
            connect: () => Promise.resolve(nodeConnection()),
            persist: ok,
          }}
        >
          <p>ready</p>
        </App>
      </StrictMode>,
    );
    expect(await screen.findByText("ready")).toBeInTheDocument();
  });

  it("Try again after a failure opens the app", async () => {
    let calls = 0;
    const connect = () => {
      calls++;
      return calls === 1
        ? Promise.reject(new Error("first try fails"))
        : Promise.resolve(nodeConnection());
    };
    render(
      <App bootDeps={{ lock: exclusiveLock(), connect, persist: ok }}>
        <p>ready</p>
      </App>,
    );
    await userEvent.click(
      await screen.findByRole("button", { name: en.common.retry }),
    );
    expect(await screen.findByText("ready")).toBeInTheDocument();
  });

  it("provides the database to the app", async () => {
    function Probe() {
      useDb();
      return <p>has db</p>;
    }
    render(
      <App
        bootDeps={{
          lock: ok,
          connect: () => Promise.resolve(nodeConnection()),
          persist: ok,
        }}
      >
        <Probe />
      </App>,
    );
    expect(await screen.findByText("has db")).toBeInTheDocument();
  });

  it("a failed write replaces the app with a reload screen", async () => {
    function Saver() {
      const action = useDbAction();
      return (
        <button
          type="button"
          onClick={() => {
            action.run(() => Promise.reject(new Error("QuotaExceededError")));
          }}
        >
          save
        </button>
      );
    }
    render(
      <App
        bootDeps={{
          lock: ok,
          connect: () => Promise.resolve(nodeConnection()),
          persist: ok,
        }}
      >
        <Saver />
      </App>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "save" }));
    expect(await screen.findByText(en.boot.writeFailed)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.boot.reloadApp }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "save" })).toBeNull();
  });
});
