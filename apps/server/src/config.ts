import { ServerName } from "@reptile/shared";
import { z } from "zod";

export type RegistrationPolicy =
  { mode: "open" | "closed" } | { mode: "invite"; code: string };

const config = z.object({
  REPTILE_SERVER_NAME: ServerName.default("RepTile"),
  REPTILE_REGISTRATION: z.enum(["open", "closed", "invite"]).default("open"),
  REPTILE_INVITE_CODE: z.string().trim().default(""),
  WEB_ORIGIN: z.string().optional(),
  RESEND_API_KEY: z.string().trim().min(1).optional(),
  MAIL_FROM: z.email().optional(),
  HOST: z.string().trim().min(1).default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z.string().refine((value) => {
    // Invalid URL exceptions can carry the input, including credentials.
    const url = URL.parse(value);
    return (
      url !== null &&
      (url.protocol === "postgresql:" || url.protocol === "postgres:") &&
      url.hostname.length > 0 &&
      url.pathname.length > 1
    );
  }),
});

export function parseConfig(env: NodeJS.ProcessEnv) {
  const result = config.safeParse(env);
  if (!result.success) {
    const fields = result.error.issues.map((i) => i.path.join("."));
    throw new Error("Invalid server configuration for " + fields.join(", "));
  }
  const {
    REPTILE_SERVER_NAME: serverName,
    HOST: host,
    PORT: port,
    DATABASE_URL: databaseUrl,
  } = result.data;
  const {
    WEB_ORIGIN: origin,
    RESEND_API_KEY: key,
    MAIL_FROM: from,
  } = result.data;
  const { REPTILE_REGISTRATION: mode, REPTILE_INVITE_CODE: code } = result.data;
  if (mode === "invite" && !/^[A-Za-z0-9_-]{16,128}$/.test(code))
    throw Error(
      "Set REPTILE_INVITE_CODE to 16–128 URL-safe characters for invite registration",
    );
  if (mode === "open" && code)
    throw Error(
      "Set REPTILE_REGISTRATION=invite or remove REPTILE_INVITE_CODE",
    );
  const registration: RegistrationPolicy =
    mode === "invite" ? { mode, code } : { mode };
  if (origin === undefined && key === undefined && from === undefined)
    return { serverName, host, port, databaseUrl, auth: undefined };
  if (origin === "native-only" && key && from)
    return {
      serverName,
      host,
      port,
      databaseUrl,
      auth: { origin: null, key, from, registration },
    };
  const web = origin ? URL.parse(origin) : null;
  if (
    !origin ||
    !web ||
    web.origin !== origin ||
    !(
      web.protocol === "https:" ||
      (web.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(web.hostname))
    ) ||
    !key ||
    !from
  )
    throw Error("Configure WEB_ORIGIN, RESEND_API_KEY and MAIL_FROM together");
  return {
    serverName,
    host,
    port,
    databaseUrl,
    auth: { origin, key, from, registration },
  };
}
