import { describe, expect, it, vi } from "vitest";
import { apiOrigin, createSession, discoverServer } from "./session.ts";
import { nativeStore } from "../../platform/refreshStore.ts";

const origin = "https://api.example.test";
const profile = {
  id: "10000000-0000-4000-8000-000000000001",
  email: "member@example.test",
};
const accessToken = "a".repeat(43),
  refreshToken = "b".repeat(43),
  next = "c".repeat(43);
const web = { accessToken, expiresIn: 600 };
const session = { ...web, refreshToken };
const info = {
  service: "reptile",
  name: "Home gym",
  version: "0.1.0",
  apiVersion: 1,
  features: {
    accounts: true,
    sync: true,
    registration: true,
    accountDeletion: true,
  },
};
const unauthorized = () => new Response(null, { status: 401 });

describe("account session", () => {
  it("only accepts exact HTTPS origins or local development origins", () => {
    for (const value of [
      undefined,
      "",
      "http://example.test",
      "https://secret@example.test",
      "https://example.test/path",
      "null",
    ])
      expect(apiOrigin(value)).toBeNull();
    expect(apiOrigin(origin)).toBe(origin);
    expect(apiOrigin("http://localhost:3001")).toBe("http://localhost:3001");
  });
  it("keeps web credentials in cookies, sharing one rotation across overlapping restores", async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(web))
      .mockResolvedValueOnce(Response.json(profile))
      .mockResolvedValueOnce(Response.json(profile))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const auth = createSession(origin, null, send);
    expect(await Promise.all([auth.restore(), auth.restore()])).toEqual([
      profile,
      profile,
    ]);
    expect(send.mock.calls[0]).toMatchObject([
      origin + "/auth/refresh",
      { credentials: "include", body: "{}", redirect: "error" },
    ]);
    expect(send.mock.calls[1]?.[1]?.headers).toEqual({
      Authorization: "Bearer " + accessToken,
    });
    await auth.logout();
    expect(send.mock.calls.at(-1)).toMatchObject([
      origin + "/auth/logout",
      { body: "{}" },
    ]);
  });
  it("persists only the rotated native refresh secret across app restarts and clears it on logout", async () => {
    let value: string | null = null;
    const store = {
      read: () => Promise.resolve(value),
      write: (token: string | null) => {
        value = token;
        return Promise.resolve();
      },
    };
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(info))
      .mockResolvedValueOnce(Response.json(session))
      .mockResolvedValueOnce(Response.json(profile))
      .mockResolvedValueOnce(Response.json(info))
      .mockResolvedValueOnce(Response.json({ ...session, refreshToken: next }))
      .mockResolvedValueOnce(Response.json(profile))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await createSession(origin, store, send).login(
      profile.email,
      "an example password",
    );
    expect(value).toBe(refreshToken);
    const restarted = createSession(origin, store, send);
    expect(await restarted.restore()).toEqual(profile);
    expect(value).toBe(next);
    expect(send.mock.calls[4]?.[1]).toMatchObject({
      credentials: "omit",
      headers: { "X-Reptile-Client": "native" },
      body: JSON.stringify({ refreshToken }),
    });
    await restarted.logout();
    expect(send.mock.calls[6]?.[1]?.body).toBe(
      JSON.stringify({ refreshToken: next }),
    );
    expect(value).toBeNull();
    expect(await restarted.restore()).toBeNull();
  });
  it("retains credentials on network failure and discards a rejected refresh token", async () => {
    const store = {
      read: () => Promise.resolve(refreshToken),
      write: vi.fn(() => Promise.resolve()),
    };
    const send = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(Error("offline"))
      .mockResolvedValueOnce(Response.json(info))
      .mockResolvedValueOnce(unauthorized());
    const auth = createSession(origin, store, send);
    await expect(auth.restore()).rejects.toThrow();
    expect(store.write).not.toHaveBeenCalled();
    expect(await auth.restore()).toBeNull();
    expect(store.write).toHaveBeenCalledWith(null);
  });
  it("revokes the new session if a native write silently fails", async () => {
    const plugin = {
      get: () => Promise.resolve({ value: next }),
      keys: () => Promise.resolve({ value: [] }),
      set: () => Promise.resolve({ value: true }),
      remove: () => Promise.resolve({ value: true }),
    };
    const store = nativeStore("account", plugin);
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(info))
      .mockResolvedValueOnce(Response.json(session))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const auth = createSession(origin, store, send);
    await expect(auth.login(profile.email, "example")).rejects.toMatchObject({
      problem: "storage",
    });
    expect(send.mock.calls[2]).toMatchObject([
      origin + "/auth/logout",
      { body: JSON.stringify({ refreshToken }) },
    ]);
  });
});

it("does not report a persistent login when a browser drops its cookie", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(web))
    .mockResolvedValueOnce(unauthorized());
  await expect(
    createSession(origin, null, send).login(
      profile.email,
      "an example password",
    ),
  ).rejects.toMatchObject({ problem: "cookie" });
});

it("never sends a diary through a different or signed-out session", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(web))
    .mockResolvedValueOnce(Response.json(profile))
    .mockResolvedValueOnce(Response.json(profile))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const auth = createSession(origin, null, send);
  await expect(auth.transport("other")).rejects.toMatchObject({
    problem: "expired",
  });
  const api = await auth.transport(auth.owner(profile.id));
  await auth.logout();
  await expect(api.pull(0)).rejects.toMatchObject({ problem: "expired" });
  expect(
    send.mock.calls.every(
      ([url]) => typeof url === "string" && url.startsWith(origin + "/auth/"),
    ),
  ).toBe(true);
});

it("only clears the native credential after a confirmed deletion", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(info))
    .mockResolvedValueOnce(Response.json(session))
    .mockResolvedValueOnce(Response.json(profile))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(Response.json(profile))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const write = vi
    .fn<(value: string | null) => Promise<void>>()
    .mockResolvedValue(undefined);
  const auth = createSession(
    origin,
    { read: () => Promise.resolve(refreshToken), write },
    send,
  );
  const expected = auth.owner(profile.id);
  await expect(auth.deleteAccount(expected, "wrong")).rejects.toMatchObject({
    problem: "incorrectPassword",
  });
  expect(write).not.toHaveBeenCalledWith(null);
  await expect(auth.deleteAccount(expected, "test passphrase")).resolves.toBe(
    true,
  );
  expect(send.mock.calls[5]).toMatchObject([
    origin + "/account/delete",
    {
      credentials: "omit",
      headers: {
        "X-Reptile-Client": "native",
        Authorization: "Bearer " + accessToken,
      },
      body: JSON.stringify({ password: "test passphrase" }),
    },
  ]);
  expect(write).toHaveBeenLastCalledWith(null);
});

it("checks native compatibility without credentials and retries failures", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ ...info, apiVersion: 2 }))
    .mockResolvedValueOnce(Response.json(info))
    .mockResolvedValueOnce(Response.json(session))
    .mockResolvedValueOnce(Response.json(profile));
  const store = { read: () => Promise.resolve(refreshToken), write: vi.fn() };
  const auth = createSession(origin, store, send);
  await expect(auth.restore()).rejects.toMatchObject({
    problem: "incompatible",
  });
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]).toMatchObject([
    origin + "/server/info",
    {
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    },
  ]);
  expect(send.mock.calls[0]?.[1]?.headers).toBeUndefined();
  expect(send.mock.calls[0]?.[1]?.body).toBeUndefined();
  expect(store.write).not.toHaveBeenCalled();
  expect(await auth.restore()).toEqual(profile);
  expect(send).toHaveBeenCalledTimes(4);
});

it.each([
  { ...info, service: "other" },
  { ...info, features: { ...info.features, accounts: false } },
  { ...info, features: { ...info.features, sync: false } },
  { apiVersion: 1 },
])("blocks login to an incompatible server", async (metadata) => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(metadata));
  const auth = createSession(
    origin,
    { read: () => Promise.resolve(null), write: vi.fn() },
    send,
  );
  await expect(auth.login(profile.email, "example")).rejects.toMatchObject({
    problem: "incompatible",
  });
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]?.[0]).toBe(origin + "/server/info");
});

it("checks addresses before discovery and handles missing or invalid metadata", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response("", { status: 404 }))
    .mockResolvedValueOnce(new Response("<html>"))
    .mockResolvedValueOnce(new Response("", { status: 503 }));
  await expect(
    discoverServer("http://insecure.example", send),
  ).rejects.toMatchObject({ problem: "incompatible" });
  expect(send).not.toHaveBeenCalled();
  for (const problem of ["incompatible", "incompatible", "unavailable"])
    await expect(discoverServer(origin, send)).rejects.toMatchObject({
      problem,
    });
});

it("allows existing accounts when registration is closed", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({
        ...info,
        features: { ...info.features, registration: false },
      }),
    )
    .mockResolvedValueOnce(Response.json(session))
    .mockResolvedValueOnce(Response.json(profile));
  const auth = createSession(
    origin,
    { read: () => Promise.resolve(null), write: vi.fn() },
    send,
  );
  await expect(
    auth.code("register", profile.email, "en"),
  ).rejects.toMatchObject({ problem: "registrationClosed" });
  expect(send).toHaveBeenCalledTimes(1);
  expect(await auth.login(profile.email, "example")).toEqual(profile);
});

it("retires the previous native session only when the server change is saved", async () => {
  const send = vi.fn<typeof fetch>();
  const session = createSession(
    origin,
    { read: () => Promise.resolve(null), write: vi.fn() },
    send,
  );
  await expect(
    session.requireSignedOut(() => {
      throw Error("not saved");
    }),
  ).rejects.toThrow("not saved");
  await session.requireSignedOut(() => undefined);
  await expect(session.login(profile.email, "example")).rejects.toMatchObject({
    problem: "expired",
  });
  expect(send).not.toHaveBeenCalled();
});
