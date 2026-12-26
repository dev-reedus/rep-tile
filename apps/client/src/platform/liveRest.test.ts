import { expect, it, vi } from "vitest";
import { createLiveRest } from "./liveRest.ts";

const timer = {
  endsAt: 1900000000000,
  title: "Rest timer",
  finished: "Rest over",
};

it("keeps the web timer in the app", async () => {
  const sync = vi.fn(() => Promise.resolve());
  const show = createLiveRest(false, { sync });
  await show(timer);
  await show(null);
  expect(sync).not.toHaveBeenCalled();
});

it("queues cancellation behind a slow start, even if the native request fails", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  let fail = () => {};
  const sync = vi
    .fn(() => Promise.resolve())
    .mockImplementationOnce(
      () =>
        new Promise<void>((_, reject) => {
          fail = () => {
            reject(Error("disabled"));
          };
        }),
    );
  const show = createLiveRest(true, { sync });
  const start = show(timer);
  const cancel = show(null);
  await Promise.resolve();
  expect(sync).toHaveBeenCalledTimes(1);
  expect(sync).toHaveBeenCalledWith(timer);
  fail();
  await Promise.all([start, cancel]);
  expect(sync).toHaveBeenLastCalledWith({ endsAt: 0 });
  warn.mockRestore();
});
