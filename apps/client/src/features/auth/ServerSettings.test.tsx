// @vitest-environment jsdom
import { cleanup, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DbProvider } from "../../db/react/DbProvider.tsx";
import { testContext } from "../../db/test/helpers.ts";
import { initI18n } from "../../i18n/i18n.ts";
import en from "../../i18n/en.json";
import { AccountSettings } from "./AccountSettings.tsx";
import {
  AccountProvider,
  customOrigin,
  useAccountServer,
} from "./AccountProvider.tsx";
import { WelcomeScreen } from "./WelcomeScreen.tsx";
import { syncState } from "../../sync/diary.ts";

const tokens = new Map<string, string>();
vi.mock("../../platform/refreshStore.ts", () => ({
  refreshStore: (origin: string) => ({
    read: () => Promise.resolve(tokens.get(origin) ?? null),
    write: vi.fn(),
  }),
}));
const copy = en.server;
const origin = "https://gym.example.test";
const other = "https://second.example.test";
const send = vi.fn<typeof fetch>();
const metadata = () =>
  Response.json({
    service: "reptile",
    name: "Home gym",
    apiVersion: 1,
    version: "1.2.0",
    features: {
      accounts: true,
      sync: true,
      registration: true,
      accountDeletion: true,
    },
  });
const click = async (name: string) =>
  userEvent.click(await screen.findByRole("button", { name }));
beforeEach(async () => {
  await initI18n("en");
  send.mockReset();
  vi.stubGlobal("fetch", send);
});
afterEach(() => {
  cleanup();
  tokens.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
});
async function mount(
  defaultOrigin: string | null = null,
  welcome = false,
  native = true,
) {
  const ctx = await testContext();
  const view = render(
    <DbProvider ctx={ctx}>
      <AccountProvider
        native={native}
        defaultOrigin={defaultOrigin}
        welcome={welcome}
      >
        {welcome ? <WelcomeScreen onDone={vi.fn()} /> : <AccountSettings />}
      </AccountProvider>
    </DbProvider>,
  );
  return { ctx, ...view };
}
it("accepts HTTPS origins only, including a trailing slash and custom ports", () => {
  expect(customOrigin("  https://GYM.example.test:8443/ ")).toBe(
    "https://gym.example.test:8443",
  );
  for (const value of [
    "http://localhost",
    "https://me:password@gym.test",
    "https://gym.test/path",
    "https://gym.test?token=x",
    "https://gym.test/#x",
    "https://gym.test/a/..",
    "invalid",
  ])
    expect(customOrigin(value)).toBeNull();
});
it("requires a tested address and explicit choice on welcome, persists it only on native", async () => {
  const { unmount } = await mount(null, true);
  expect(send).not.toHaveBeenCalled();
  await click(copy.custom);
  const input = screen.getByLabelText(copy.address);
  await userEvent.type(input, origin);
  send.mockResolvedValueOnce(metadata());
  await click(copy.test);
  expect(await screen.findByText("Home gym")).toBeVisible();
  expect(screen.getByText(copy.warning)).toBeVisible();
  await userEvent.type(input, "x");
  expect(screen.queryByRole("button", { name: copy.use })).toBeNull();
  await userEvent.type(input, "{Backspace}");
  send.mockResolvedValueOnce(metadata());
  await click(copy.test);
  await click(copy.use);
  expect(
    await screen.findByRole("button", { name: en.auth.login }),
  ).toBeVisible();
  expect(send).toHaveBeenCalledTimes(2);
  unmount();
  const settings = await mount();
  expect(screen.getByText(origin)).toBeVisible();
  settings.unmount();
  await mount(null, false, false);
  expect(screen.queryByText(origin)).toBeNull();
  expect(screen.queryByText(copy.custom)).toBeNull();
});
it("requires sign-out and keeps the selected origin when discovery fails", async () => {
  tokens.set(origin, "secret");
  await mount(origin);
  await click(copy.change);
  expect(await screen.findByText(en.auth.signOutFirst)).toBeVisible();
  expect(send).not.toHaveBeenCalled();
  await click(en.auth.close);
  tokens.clear();
  await click(copy.change);
  await userEvent.type(await screen.findByLabelText(copy.address), other);
  send.mockRejectedValueOnce(Error("offline"));
  await click(copy.test);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    en.auth.unavailable,
  );
  await click(en.auth.close);
  expect(screen.getByText(origin)).toBeVisible();
});
it("keeps the original diary binding when switching and restoring the default", async () => {
  const { ctx } = await mount(origin);
  const owner = origin + "/user";
  await ctx.db.run(
    "INSERT INTO sync_state(id,owner,cursor,enabled) VALUES(1,?,12,0)",
    [owner],
  );
  await click(copy.change);
  await userEvent.type(await screen.findByLabelText(copy.address), other);
  send.mockResolvedValueOnce(metadata());
  await click(copy.test);
  await click(copy.use);
  expect(await screen.findByText(other)).toBeVisible();
  expect(await syncState(ctx.db)).toMatchObject({
    owner,
    cursor: 12,
    enabled: 0,
  });
  await click(copy.change);
  send.mockResolvedValueOnce(metadata());
  await click(copy.restore);
  await click(copy.use);
  expect(await screen.findByText(origin)).toBeVisible();
  expect(send.mock.calls.map(([url]) => url)).toEqual([
    other + "/server/info",
    origin + "/server/info",
  ]);
});

it("rechecks credentials at confirmation and leaves the current selection on failure", async () => {
  await mount(origin);
  await click(copy.change);
  await userEvent.type(await screen.findByLabelText(copy.address), other);
  send.mockResolvedValueOnce(metadata());
  await click(copy.test);
  tokens.set(origin, "new session");
  await click(copy.use);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    en.auth.signOutFirst,
  );
  tokens.clear();
  const fail = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementationOnce(() => {
      throw Error("full");
    });
  try {
    await click(copy.use);
    expect(await screen.findByRole("alert")).toHaveTextContent(en.auth.storage);
  } finally {
    fail.mockRestore();
  }
  await click(en.auth.close);
  expect(screen.getByText(origin)).toBeVisible();
  expect(send).toHaveBeenCalledTimes(1);
});

it("pauses sync before changing servers and never probes the new host with the old diary", async () => {
  const { ctx } = await mount(origin);
  const owner = origin + "/user";
  await ctx.db.run(
    "INSERT INTO sync_state(id,owner,cursor,enabled) VALUES(1,?,4,1)",
    [owner],
  );
  await click(copy.change);
  await userEvent.type(await screen.findByLabelText(copy.address), other);
  send.mockResolvedValueOnce(metadata());
  await click(copy.test);
  await click(copy.use);
  expect(await screen.findByText(other)).toBeVisible();
  expect(await syncState(ctx.db)).toMatchObject({
    owner,
    cursor: 4,
    enabled: 0,
  });
  expect(send).toHaveBeenCalledTimes(1);
});

it.each([
  [false, origin, origin],
  [false, "https://invalid.example/path", null],
  [true, origin, null],
] as const)(
  "reads deployment metadata only on web (native %s, origin %s)",
  async (native, content, expected) => {
    const ctx = await testContext();
    const meta = document.createElement("meta");
    meta.name = "reptile-api";
    meta.content = content;
    document.head.append(meta);
    try {
      const { result } = renderHook(useAccountServer, {
        wrapper: ({ children }) => (
          <DbProvider ctx={ctx}>
            <AccountProvider native={native} welcome>
              {children}
            </AccountProvider>
          </DbProvider>
        ),
      });
      expect(result.current.defaultOrigin).toBe(expected);
      expect(result.current.session?.origin ?? null).toBe(expected);
    } finally {
      meta.remove();
    }
  },
);

vi.mock("../../platform/qrScanner.ts", () => ({ scanQr: vi.fn() }));
it("fills the address from a QR code without contacting or selecting the server", async () => {
  const { scanQr } = await import("../../platform/qrScanner.ts");
  vi.mocked(scanQr).mockImplementationOnce((_, done) => {
    done(origin + "/");
    return vi.fn();
  });
  await mount(null, true);
  await click(copy.custom);
  await click(copy.scan);
  expect(await screen.findByLabelText(copy.address)).toHaveValue(origin);
  expect(send).not.toHaveBeenCalled();
  expect(localStorage.getItem("reptile.customServer")).toBeNull();
  send.mockResolvedValueOnce(metadata());
  await click(copy.test);
  expect(await screen.findByText("Home gym")).toBeVisible();
  expect(localStorage.getItem("reptile.customServer")).toBeNull();
  await click(copy.use);
  expect(localStorage.getItem("reptile.customServer")).toBe(origin);
});
it.each([
  null,
  "http://example.test",
  "https://user:pass@example.test",
  "https://example.test?invite=secret",
  "https://example.test/path",
  "https://example.test\nhttps://other.test",
])("preserves manual input after a failed scan (%s)", async (value) => {
  const { scanQr } = await import("../../platform/qrScanner.ts");
  vi.mocked(scanQr).mockImplementationOnce((_, done) => {
    done(value);
    return vi.fn();
  });
  await mount(null, true);
  await click(copy.custom);
  await userEvent.type(await screen.findByLabelText(copy.address), origin);
  await click(copy.scan);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    value === null ? copy.cameraError : copy.invalidQr,
  );
  expect(screen.getByLabelText(copy.address)).toHaveValue(origin);
  expect(send).not.toHaveBeenCalled();
});
