// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { describe, expect, it } from "vitest";
import { nodeConnection } from "./db/test/node-connection.ts";
import en from "./i18n/en.json";
import { App } from "./App.tsx";
import { NewerSchemaError } from "./db/errors.ts";
import { useDb, useDbAction } from "./db/react/hooks.ts";

async function continueOffline() {
  await userEvent.click(
    await screen.findByRole("button", { name: en.welcome.offline }),
  );
}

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
    await continueOffline();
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

  it("shows a boot error when the queued tab lock fails", async () => {
    render(
      <App
        bootDeps={{
          lock: () => Promise.resolve(false),
          waitForLock: () => Promise.reject(new Error("storage unavailable")),
          connect: () => Promise.reject(new Error("unused")),
          persist: ok,
        }}
      >
        <p>ready</p>
      </App>,
    );
    expect(await screen.findByText(en.boot.error)).toBeInTheDocument();
    expect(screen.queryByText("ready")).toBeNull();
  });

  it("opens by itself when the other tab lets go of the lock", async () => {
    let release: () => void = () => undefined;
    const freed = new Promise<void>((r) => {
      release = r;
    });
    let connects = 0;
    render(
      <App
        bootDeps={{
          lock: () => Promise.resolve(false),
          waitForLock: () => freed,
          connect: () => {
            connects += 1;
            return Promise.resolve(nodeConnection());
          },
          persist: ok,
        }}
      >
        <p>ready</p>
      </App>,
    );
    expect(await screen.findByText(en.boot.locked)).toBeInTheDocument();
    release();
    await continueOffline();
    expect(await screen.findByText("ready")).toBeInTheDocument();
    expect(connects).toBe(1);
  });

  it("Try again on the locked screen asks for the lock again", async () => {
    let asks = 0;
    render(
      <App
        bootDeps={{
          lock: () => {
            asks += 1;
            return Promise.resolve(asks > 1);
          },
          connect: () => Promise.resolve(nodeConnection()),
          persist: ok,
        }}
      >
        <p>ready</p>
      </App>,
    );
    await userEvent.click(
      await screen.findByRole("button", { name: en.common.retry }),
    );
    await continueOffline();
    expect(await screen.findByText("ready")).toBeInTheDocument();
  });

  it("a reload for an update that brings the same screen back says so", async () => {
    sessionStorage.clear();
    const deps = {
      lock: ok,
      connect: () => Promise.reject(new NewerSchemaError("saved by schema v9")),
      persist: ok,
    };
    const { unmount } = render(
      <App bootDeps={deps} onReload={() => undefined}>
        <p>ready</p>
      </App>,
    );
    await userEvent.click(
      await screen.findByRole("button", { name: en.boot.reload }),
    );
    unmount();
    render(
      <App bootDeps={deps} onReload={() => undefined}>
        <p>ready</p>
      </App>,
    );
    expect(
      await screen.findByText(en.boot.newerSchemaStuck),
    ).toBeInTheDocument();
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
    await continueOffline();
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
    await continueOffline();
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
    await continueOffline();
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
    await continueOffline();
    await userEvent.click(await screen.findByRole("button", { name: "save" }));
    expect(await screen.findByText(en.boot.writeFailed)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.boot.reloadApp }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "save" })).toBeNull();
  });
});
