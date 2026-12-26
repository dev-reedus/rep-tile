import { afterEach, expect, it, vi } from "vitest";

import { authenticateKey, passkeyDomain, registerKey } from "./passkeys.ts";
const { get, create } = vi.hoisted(() => ({ get: vi.fn(), create: vi.fn() }));
vi.mock("@capawesome/capacitor-passkeys", () => ({
  Passkeys: { getPasskey: get, createPasskey: create },
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("limits native passkeys to the build's paired API and RP", () => {
  vi.stubEnv("VITE_API_ORIGIN", "https://api.example.test");
  vi.stubEnv("VITE_PASSKEY_RP_ID", "app.example.test");
  expect(passkeyDomain("https://custom.example.test", true)).toBeNull();
  expect(passkeyDomain("https://api.example.test", true)).toBe(
    "app.example.test",
  );
  vi.stubEnv("VITE_PASSKEY_RP_ID", "");
  expect(passkeyDomain("https://api.example.test", true)).toBeNull();
});
it("checks both RP IDs before asking the platform for credentials", async () => {
  const base = { challenge: "a".repeat(43), timeout: 60000 };
  await expect(
    authenticateKey("localhost", {
      ...base,
      rpId: "other.test",
      userVerification: "required",
    }),
  ).rejects.toThrow("Wrong passkey domain");
  await expect(
    registerKey("localhost", {
      ...base,
      rp: { id: "other.test", name: "RepTile" },
      user: { name: "User", displayName: "User", id: "YWJj" },
      pubKeyCredParams: [{ alg: -7, type: "public-key" }],
      authenticatorSelection: {
        residentKey: "required",
        requireResidentKey: true,
        userVerification: "required",
      },
      excludeCredentials: [],
      attestation: "none",
    }),
  ).rejects.toThrow("Wrong passkey domain");
  expect(get).not.toHaveBeenCalled();
  expect(create).not.toHaveBeenCalled();
});

it("persists a native passkey login through the existing secure refresh store", async () => {
  const { createSession } = await import("../features/auth/session.ts");
  const origin = "https://api.example.test";
  const rp = "app.example.test";
  vi.stubEnv("VITE_API_ORIGIN", origin);
  vi.stubEnv("VITE_PASSKEY_RP_ID", rp);
  const store = {
    read: vi.fn(() => Promise.resolve(null)),
    write: vi.fn(() => Promise.resolve()),
  };
  const profile = {
    id: "10000000-0000-4000-8000-000000000001",
    email: "member@example.test",
  };
  const info = {
    service: "reptile",
    name: "Test",
    apiVersion: 1,
    version: "1",
    features: {
      accounts: true,
      sync: true,
      registration: true,
      accountDeletion: true,
      passkeys: { rp, android: true },
    },
  };
  const options = {
    challenge: "c".repeat(43),
    rpId: rp,
    timeout: 60000,
    userVerification: "required",
  };
  const credential = {
    id: "YWJj",
    rawId: "YWJj",
    type: "public-key",
    response: {
      userHandle: "YWJj",
      authenticatorData: "YWJj",
      clientDataJSON: "YWJj",
      signature: "YWJj",
    },
  } as const;
  get.mockResolvedValueOnce(credential);
  const refreshToken = "r".repeat(43);
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(info))
    .mockResolvedValueOnce(Response.json(options))
    .mockResolvedValueOnce(
      Response.json({
        accessToken: "a".repeat(43),
        refreshToken,
        expiresIn: 600,
      }),
    )
    .mockResolvedValueOnce(Response.json(profile));
  const session = createSession(origin, store, send);
  expect(await session.supportsPasskeys()).toBe(true);
  expect(await session.passkeyLogin()).toEqual(profile);
  expect(store.write).toHaveBeenCalledWith(refreshToken);
  expect(send.mock.calls[2]).toMatchObject([
    origin + "/auth/passkeys/login",
    {
      credentials: "omit",
      headers: { "X-Reptile-Client": "native" },
      body: JSON.stringify({ challenge: options.challenge, credential }),
    },
  ]);
});
