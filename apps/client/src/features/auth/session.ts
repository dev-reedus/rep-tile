import {
  passkeyDomain,
  supportsPasskeys,
  registerKey,
  authenticateKey,
} from "../../platform/passkeys.ts";
import type { Transport } from "../../sync/diary.ts";
import {
  API_VERSION,
  PasskeyList,
  PasskeyLabel,
  PasskeyRename,
  PasskeyRemove,
  ServerInfo,
  AuthSession,
  DeleteAccount,
  CompleteChallenge,
  VerifyRegistration,
  EmailRequest,
  LoginRequest,
} from "@reptile/shared";
import { z } from "zod";
import type { RefreshStore } from "../../platform/refreshStore.ts";
import type { Language } from "../../i18n/language.ts";

const Profile = z.object({ id: z.uuid(), email: z.email() });
export type Profile = z.infer<typeof Profile>;
export type Problem =
  | "passkeyFailed"
  | "signOutFirst"
  | "invitationRequired"
  | "registrationClosed"
  | "incompatible"
  | "invalid"
  | "credentials"
  | "expired"
  | "limited"
  | "unavailable"
  | "storage"
  | "incorrectPassword"
  | "incomplete"
  | "cleanup"
  | "cookie";
export class AuthError extends Error {
  constructor(readonly problem: Problem) {
    super(problem);
  }
}

export function apiOrigin(value: unknown) {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    if (
      url.origin === value &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(url.hostname)))
    )
      return value;
  } catch {
    /* Invalid configuration disables accounts. */
  }
  return null;
}

// Only query the selected origin. Discovery never carries account or diary data.
export async function discoverServer(
  origin: string,
  send: typeof fetch = fetch,
) {
  if (!apiOrigin(origin)) throw new AuthError("incompatible");
  let response: Response;
  try {
    response = await send(origin + "/server/info", {
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new AuthError("unavailable");
  }
  if (response.status === 404) throw new AuthError("incompatible");
  if (response.status !== 200) throw new AuthError("unavailable");
  const parsed = ServerInfo.safeParse(await response.json().catch(() => null));
  if (
    !parsed.success ||
    parsed.data.apiVersion !== API_VERSION ||
    !parsed.data.features.accounts ||
    !parsed.data.features.sync ||
    !parsed.data.features.accountDeletion
  )
    throw new AuthError("incompatible");
  return parsed.data;
}

export function createSession(
  origin: string,
  store: RefreshStore | null,
  send: typeof fetch = fetch,
) {
  const rp = passkeyDomain(origin, !!store);
  async function ceremony<T>(
    operation: (domain: string, raw: unknown) => Promise<T>,
    response: Response,
  ) {
    if (!rp) throw new AuthError("passkeyFailed");
    try {
      return await operation(rp, await response.json());
    } catch {
      throw new AuthError("passkeyFailed");
    }
  }
  let retired = false;
  let access: { token: string; until: number } | undefined;
  // Serialize all session mutations, including Strict Mode effects. Only the
  // tab holding the app's exclusive database lock can open Settings.
  let pending = Promise.resolve();
  function serial<T>(work: () => Promise<T>) {
    const result = pending.then(work);
    pending = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  // Recheck the policy on entering signup. Never cache a failed probe.
  let discovery: Promise<ServerInfo> | undefined;
  function registrationInfo() {
    discovery = discoverServer(origin, send).catch((error: unknown) => {
      discovery = undefined;
      throw error;
    });
    return discovery;
  }
  async function request(route: string, body: object, bearer?: string) {
    if (retired) throw new AuthError("expired");
    if (store) {
      const info = await (discovery ?? registrationInfo());
      if (
        (route === "register" || route === "verify") &&
        !info.features.registration
      )
        throw new AuthError("registrationClosed");
    }
    const get = route === "me" || route === "passkeys";
    const response = await send(origin + "/auth/" + route, {
      method: get ? "GET" : "POST",
      credentials: store ? "omit" : "include",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(12000),
      headers: {
        ...(store ? { "X-Reptile-Client": "native" } : {}),
        ...(bearer ? { Authorization: "Bearer " + bearer } : {}),
        ...(get ? {} : { "Content-Type": "application/json" }),
      },
      body: get ? undefined : JSON.stringify(body),
    });
    if (
      response.status === 403 &&
      (route === "register" || route === "verify")
    ) {
      const result = z
        .object({ error: z.string() })
        .safeParse(await response.json().catch(() => null));
      if (result.data?.error === "registration_closed")
        throw new AuthError("registrationClosed");
      if (result.data?.error === "invitation_required")
        throw new AuthError("invitationRequired");
    }
    if (route.startsWith("passkeys/")) {
      if (
        response.status === 403 &&
        (route === "passkeys/add/options" || route === "passkeys/remove")
      )
        throw new AuthError("incorrectPassword");
      if (
        response.status === 400 ||
        (response.status === 401 && route === "passkeys/login")
      )
        throw new AuthError("passkeyFailed");
    }
    if (!response.ok)
      throw new AuthError(
        response.status === 401
          ? route === "login"
            ? "credentials"
            : "expired"
          : response.status === 400
            ? "invalid"
            : response.status === 429
              ? "limited"
              : "unavailable",
      );
    return response;
  }

  async function secure<T>(operation: () => Promise<T>) {
    try {
      return await operation();
    } catch {
      throw new AuthError("storage");
    }
  }
  async function credentials() {
    if (!store) return {};
    const refreshToken = await secure(() => store.read());
    return refreshToken ? { refreshToken } : null;
  }

  async function establish(
    route: "login" | "refresh" | "passkeys/login",
    body: object,
  ) {
    const response = await request(route, body);
    const session = AuthSession.parse(await response.json());
    if (store) {
      const refreshToken = session.refreshToken;
      if (!refreshToken) throw new AuthError("unavailable");
      try {
        await secure(() => store.write(refreshToken));
      } catch (error) {
        await request("logout", { refreshToken }).catch(() => undefined);
        throw error;
      }
    } else if (session.refreshToken) throw new AuthError("unavailable");
    access = {
      token: session.accessToken,
      until: Date.now() + (session.expiresIn - 30) * 1000,
    };
  }

  async function profile(): Promise<Profile | null> {
    try {
      if (!access || access.until <= Date.now()) {
        const body = await credentials();
        if (!body) return null;
        await establish("refresh", body);
      }
      if (!access) return null;
      const response = await request("me", {}, access.token);
      return Profile.parse(await response.json());
    } catch (error) {
      if (!(error instanceof AuthError) || error.problem !== "expired")
        throw error;
      access = undefined;
      if (store) await secure(() => store.write(null));
      return null;
    }
  }
  function owner(id: string) {
    return origin + "/" + id;
  }
  // Once the server revoked the session, a local storage error cannot
  // undo that operation. Let the UI finish the user's diary choice.
  async function forgetSession() {
    access = undefined;
    if (!store) return true;
    try {
      await store.write(null);
      return true;
    } catch {
      return false;
    }
  }
  // Capture the verified session. A later sign-in cannot redirect an
  // already running upload to another account.
  async function verified(expected: string) {
    const user = await profile();
    const current = access;
    if (!current || !user || owner(user.id) !== expected)
      throw new AuthError("expired");
    return current;
  }
  async function accountRequest(expected: string, password?: string) {
    const current = await verified(expected);
    const removing = password !== undefined;
    const response = await send(
      origin + (removing ? "/account/delete" : "/account/export"),
      {
        method: removing ? "POST" : "GET",
        credentials: store || !removing ? "omit" : "include",
        redirect: "error",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(30000),
        headers: {
          Authorization: "Bearer " + current.token,
          ...(store ? { "X-Reptile-Client": "native" } : {}),
          ...(removing ? { "Content-Type": "application/json" } : {}),
        },
        body: removing
          ? JSON.stringify(DeleteAccount.parse({ password }))
          : undefined,
      },
    );
    if (response.status === 403 && removing)
      throw new AuthError("incorrectPassword");
    if (response.status === 409 && !removing) throw new AuthError("incomplete");
    if (response.status !== (removing ? 204 : 200))
      throw new AuthError(
        response.status === 401
          ? "expired"
          : response.status === 429
            ? "limited"
            : "unavailable",
      );
    return response;
  }
  function transport(expected: string): Promise<Transport> {
    return serial(async () => {
      const current = await verified(expected);
      async function exchange(path: string, body?: object) {
        if (access !== current) throw new AuthError("expired");
        const response = await send(origin + "/sync/" + path, {
          method: body ? "POST" : "GET",
          credentials: "omit",
          redirect: "error",
          cache: "no-store",
          referrerPolicy: "no-referrer",
          signal: AbortSignal.timeout(20000),
          headers: {
            Authorization: "Bearer " + current.token,
            ...(store ? { "X-Reptile-Client": "native" } : {}),
            ...(body ? { "Content-Type": "application/json" } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
        });
        if (!response.ok)
          throw new AuthError(
            response.status === 401
              ? "expired"
              : response.status === 429
                ? "limited"
                : "unavailable",
          );
        return (await response.json()) as unknown;
      }
      return {
        push: (batch) => exchange("push", batch),
        pull: (since) => exchange("pull?since=" + String(since)),
      };
    });
  }
  async function finishLogin() {
    // An HttpOnly cookie cannot be inspected from JS. Prove the browser
    // accepted it before reporting a persistent session.
    if (!store) {
      access = undefined;
      try {
        await establish("refresh", {});
      } catch (error) {
        if (error instanceof AuthError && error.problem === "expired")
          throw new AuthError("cookie");
        throw error;
      }
    }
    return profile();
  }
  return {
    origin,
    async supportsPasskeys() {
      if (!rp) return false;
      try {
        const { features } = await (discovery ?? registrationInfo());
        return (
          features.passkeys?.rp === rp &&
          (await supportsPasskeys(features.passkeys.android))
        );
      } catch {
        return false;
      }
    },
    passkeyLogin: () =>
      serial(async () => {
        const options = await request("passkeys/login/options", {});
        const proof = await ceremony(authenticateKey, options);
        await establish("passkeys/login", proof);
        return finishLogin();
      }),
    passkeys: (expected: string) =>
      serial(async () => {
        const { token } = await verified(expected);
        return PasskeyList.parse(
          await (await request("passkeys", {}, token)).json(),
        );
      }),
    addPasskey: (expected: string, label: string, password: string) =>
      serial(async () => {
        const { token } = await verified(expected);
        const name = PasskeyLabel.safeParse(label);
        if (!name.success) throw new AuthError("invalid");
        const options = await request(
          "passkeys/add/options",
          { password },
          token,
        );
        const proof = await ceremony(registerKey, options);
        await request("passkeys/add", { ...proof, label: name.data }, token);
      }),
    renamePasskey: (expected: string, id: string, label: string) =>
      serial(async () => {
        const { token } = await verified(expected);
        await request(
          "passkeys/rename",
          PasskeyRename.parse({ id, label }),
          token,
        );
      }),
    removePasskey: (expected: string, id: string, password: string) =>
      serial(async () => {
        const { token } = await verified(expected);
        await request(
          "passkeys/remove",
          PasskeyRemove.parse({ id, password }),
          token,
        );
      }),

    // Check both the in-memory session and the device key inside the same
    // queue as login and refresh. Retire this session only after a saved switch.
    requireSignedOut: (commit?: () => void) =>
      serial(async () => {
        if (retired || !store || access || (await secure(() => store.read())))
          throw new AuthError("signOutFirst");
        if (commit) {
          commit();
          retired = true;
        }
      }),
    owner,
    transport,
    serverExport: (expected: string) =>
      serial(async () => (await accountRequest(expected)).text()),
    deleteAccount: (expected: string, password: string) =>
      serial(async () => {
        await accountRequest(expected, password);
        return forgetSession();
      }),
    restore: () => serial(profile),
    login: (email: string, password: string) =>
      serial(async () => {
        await establish("login", LoginRequest.parse({ email, password }));
        return finishLogin();
      }),
    logout: () =>
      serial(async () => {
        access = undefined;
        const body = await credentials();
        if (body) await request("logout", body);
        return forgetSession();
      }),
    registrationInfo,
    async code(
      route: "register" | "forgot",
      email: string,
      language: Language,
      inviteCode?: string,
    ) {
      await request(route, {
        ...EmailRequest.parse({ email, language }),
        ...(route === "register" && inviteCode ? { inviteCode } : {}),
      });
    },
    complete: (
      route: "verify" | "reset",
      input: {
        email: string;
        token: string;
        password: string;
        inviteCode: string;
      },
    ) =>
      serial(async () => {
        const { email, token, password, inviteCode } = input;
        const data =
          route === "verify"
            ? VerifyRegistration.safeParse({ token, password, email })
            : CompleteChallenge.safeParse({ token, password });
        if (!data.success) throw new AuthError("invalid");
        await request(route, {
          ...data.data,
          ...(route === "verify" && inviteCode ? { inviteCode } : {}),
        });
        if (route === "reset") access = undefined;
      }),
  };
}
export type Session = ReturnType<typeof createSession>;
