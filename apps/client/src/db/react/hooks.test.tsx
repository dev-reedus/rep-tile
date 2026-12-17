// @vitest-environment jsdom
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { PersistenceError } from "../errors.ts";
import type { DbContext } from "../context.ts";
import { getActiveWorkout } from "../queries.ts";
import { addWorkout, testContext } from "../test/helpers.ts";
import { notifyDbChanged } from "./changes.ts";
import { DbProvider } from "./DbProvider.tsx";
import { useDb, useDbQuery, useDbWrite } from "./hooks.ts";

function wrapper(ctx: DbContext) {
  return ({ children }: { children: ReactNode }) => (
    <DbProvider ctx={ctx}>{children}</DbProvider>
  );
}

describe("DB hooks", () => {
  it("reports failed persistence even when the caller handles the rejection", async () => {
    const ctx = await testContext();
    const onWriteError = vi.fn();
    const { result } = renderHook(useDbWrite, {
      wrapper: ({ children }) => (
        <DbProvider ctx={ctx} onWriteError={onWriteError}>
          {children}
        </DbProvider>
      ),
    });
    const error = new PersistenceError();
    await expect(result.current(() => Promise.reject(error))).rejects.toBe(
      error,
    );
    expect(onWriteError).toHaveBeenCalledWith(error);
  });

  it("useDbQuery returns data and refreshes after a useDbWrite", async () => {
    const ctx = await testContext();
    const { result } = renderHook(
      () => ({
        active: useDbQuery((c) => getActiveWorkout(c), []),
        write: useDbWrite(),
      }),
      { wrapper: wrapper(ctx) },
    );
    await waitFor(() => {
      expect(result.current.active.loading).toBe(false);
    });
    expect(result.current.active.data).toBeNull();
    await act(async () => {
      await result.current.write((c) => addWorkout(c, { ended_at: null }));
    });
    await waitFor(() => {
      expect(result.current.active.data).not.toBeNull();
    });
  });

  it("refreshes after notifyDbChanged", async () => {
    const ctx = await testContext();
    const { result } = renderHook(
      () => useDbQuery((c) => getActiveWorkout(c), []),
      { wrapper: wrapper(ctx) },
    );
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    await addWorkout(ctx, { ended_at: null });
    expect(result.current.data).toBeNull();
    act(() => {
      notifyDbChanged();
    });
    await waitFor(() => {
      expect(result.current.data).not.toBeNull();
    });
  });

  it("a stale run does not overwrite a newer one", async () => {
    const ctx = await testContext();
    const resolvers: ((v: string) => void)[] = [];
    const { result, rerender } = renderHook(
      ({ key }: { key: string }) =>
        useDbQuery(
          () =>
            new Promise<string>((r) => {
              resolvers.push(() => {
                r(key);
              });
            }),
          [key],
        ),
      { wrapper: wrapper(ctx), initialProps: { key: "first" } },
    );
    rerender({ key: "second" });
    await waitFor(() => {
      expect(resolvers.length).toBe(2);
    });
    act(() => {
      resolvers[1]?.("");
    });
    await waitFor(() => {
      expect(result.current.data).toBe("second");
    });
    act(() => {
      resolvers[0]?.("");
    });
    await new Promise((r) => setTimeout(r, 10));
    expect(result.current.data).toBe("second");
  });

  it("a failure with nothing to show is thrown, for the route's error screen", async () => {
    const ctx = await testContext();
    const boom = new Error("boom");
    let caught: unknown;
    class Boundary extends Component<
      { children: ReactNode },
      { failed: boolean }
    > {
      override state = { failed: false };
      static getDerivedStateFromError() {
        return { failed: true };
      }
      override componentDidCatch(error: unknown) {
        caught = error;
      }
      override render() {
        return this.state.failed ? <p>failed</p> : this.props.children;
      }
    }
    function Reader() {
      useDbQuery(() => Promise.reject(boom), []);
      return <p>reading</p>;
    }
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <DbProvider ctx={ctx}>
        <Boundary>
          <Reader />
        </Boundary>
      </DbProvider>,
    );
    expect(await screen.findByText("failed")).toBeInTheDocument();
    expect(caught).toBe(boom);
    spy.mockRestore();
  });

  it("a failed refresh keeps the earlier data and reports the error", async () => {
    const ctx = await testContext();
    const boom = new Error("boom");
    let fail = false;
    const { result } = renderHook(
      () =>
        useDbQuery(
          () => (fail ? Promise.reject(boom) : Promise.resolve(7)),
          [],
        ),
      { wrapper: wrapper(ctx) },
    );
    await waitFor(() => {
      expect(result.current.data).toBe(7);
    });
    fail = true;
    act(() => {
      notifyDbChanged();
    });
    await waitFor(() => {
      expect(result.current.error).toBe(boom);
    });
    expect(result.current.data).toBe(7);
  });

  it("useDbWrite notifies even when the write fails", async () => {
    const ctx = await testContext();
    let runs = 0;
    const { result } = renderHook(
      () => ({
        q: useDbQuery(() => Promise.resolve(++runs), []),
        write: useDbWrite(),
      }),
      { wrapper: wrapper(ctx) },
    );
    await waitFor(() => {
      expect(result.current.q.data).toBe(1);
    });
    await act(async () => {
      await expect(
        result.current.write(() => Promise.reject(new Error("nope"))),
      ).rejects.toThrow("nope");
    });
    await waitFor(() => {
      expect(result.current.q.data).toBe(2);
    });
  });

  it("useDb outside the provider throws", () => {
    function Probe() {
      useDb();
      return null;
    }
    expect(() => render(<Probe />)).toThrow(/DbProvider/);
    expect(screen.queryByText("x")).toBeNull();
  });
});
