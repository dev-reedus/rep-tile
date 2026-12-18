import type { Transport } from "../../sync/diary.ts";
import {
  AuthSession,
  CompleteChallenge,
  EmailRequest,
  LoginRequest,
} from "@reptile/shared";
import { z } from "zod";
import type { RefreshStore } from "../../platform/refreshStore.ts";
import type { Language } from "../../i18n/language.ts";

const Profile = z.object({ id: z.uuid(), email: z.email() });
export type Profile = z.infer<typeof Profile>;
export type Problem =
  | "invalid"
  | "credentials"
  | "expired"
  | "limited"
  | "unavailable"
  | "storage"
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

export function createSession(
  origin: string,
  store: RefreshStore | null,
  send: typeof fetch = fetch,
) {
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

  async function request(route: string, body: object, bearer?: string) {
    const response = await send(origin + "/auth/" + route, {
      method: bearer ? "GET" : "POST",
      credentials: store ? "omit" : "include",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(12000),
      headers: {
        ...(store ? { "X-Reptile-Client": "native" } : {}),
        ...(bearer
          ? { Authorization: "Bearer " + bearer }
          : { "Content-Type": "application/json" }),
      },
      body: bearer ? undefined : JSON.stringify(body),
    });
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

  async function establish(route: "login" | "refresh", body: object) {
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
  // Capture the verified session. A later sign-in cannot redirect an
  // already running upload to another account.
  function transport(expected: string): Promise<Transport> {
    return serial(async () => {
      const user = await profile();
      const current = access;
      if (!current || !user || owner(user.id) !== expected)
        throw new AuthError("expired");
      async function exchange(path: string, body?: object) {
        if (!current || access !== current) throw new AuthError("expired");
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
  return {
    owner,
    transport,
    restore: () => serial(profile),
    login: (email: string, password: string) =>
      serial(async () => {
        await establish("login", LoginRequest.parse({ email, password }));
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
      }),
    logout: () =>
      serial(async () => {
        access = undefined;
        const body = await credentials();
        if (body) await request("logout", body);
        if (store) await secure(() => store.write(null));
      }),
    async code(
      route: "register" | "forgot",
      email: string,
      language: Language,
    ) {
      await request(route, EmailRequest.parse({ email, language }));
    },
    complete: (route: "verify" | "reset", token: string, password: string) =>
      serial(async () => {
        await request(route, CompleteChallenge.parse({ token, password }));
        if (route === "reset") access = undefined;
      }),
  };
}
export type Session = ReturnType<typeof createSession>;
