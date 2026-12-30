import { ServerName } from "@reptile/shared";
import { z } from "zod";
import { clientAddressPolicy } from "./clientAddress.ts";

export type RegistrationPolicy =
  { mode: "open" | "closed" } | { mode: "invite"; code: string };

const config = z.object({
  REPTILE_SERVER_NAME: ServerName.default("RepTile"),
  REPTILE_REGISTRATION: z.enum(["open", "closed", "invite"]).default("open"),
  REPTILE_INVITE_CODE: z.string().trim().default(""),
  WEB_ORIGIN: z.string().optional(),
  MAIL_PROVIDER: z.enum(["resend", "smtp"]).default("resend"),
  RESEND_API_KEY: z.string().trim().optional(),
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

const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");
const smtp = z.object({
  SMTP_HOST: z
    .string()
    .trim()
    .min(1)
    .regex(/^[^\s/@?#]+$/),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  SMTP_SECURE: flag,
  SMTP_ALLOW_PLAINTEXT: flag,
  SMTP_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(10000),
  SMTP_USER: z.string().trim().optional(),
  SMTP_PASSWORD: z.string().optional(),
});

function mailConfig(
  env: NodeJS.ProcessEnv,
  settings: z.infer<typeof config>,
  from: string,
) {
  if (settings.MAIL_PROVIDER === "resend") {
    if (!settings.RESEND_API_KEY)
      throw Error("Set RESEND_API_KEY or select MAIL_PROVIDER=smtp");
    return { provider: "resend" as const, from, key: settings.RESEND_API_KEY };
  }
  const parsed = smtp.safeParse({
    ...env,
    SMTP_PORT: env.SMTP_PORT || undefined,
  });
  if (!parsed.success)
    throw Error(
      "Invalid SMTP settings for " +
        parsed.error.issues.map((i) => i.path.join(".")).join(", "),
    );
  const {
    SMTP_HOST: host,
    SMTP_PORT: port,
    SMTP_SECURE: secure,
    SMTP_ALLOW_PLAINTEXT: plaintext,
    SMTP_TIMEOUT_MS: timeout,
    SMTP_USER: user,
    SMTP_PASSWORD: pass,
  } = parsed.data;
  if (!!user !== !!pass)
    throw Error("Configure SMTP_USER and SMTP_PASSWORD together");
  if (plaintext && (secure || user))
    throw Error(
      "SMTP_ALLOW_PLAINTEXT requires an unauthenticated relay without implicit TLS",
    );
  return {
    provider: "smtp" as const,
    from,
    host,
    port: port ?? (secure ? 465 : 587),
    secure,
    plaintext,
    timeout,
    auth: user && pass ? { user, pass } : undefined,
  };
}
export type MailConfig = ReturnType<typeof mailConfig>;

export function parseConfig(env: NodeJS.ProcessEnv) {
  const clientAddress = clientAddressPolicy(env);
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
  if (
    origin === undefined &&
    !key &&
    from === undefined &&
    result.data.MAIL_PROVIDER === "resend"
  )
    return { serverName, host, port, databaseUrl, auth: undefined };
  if (!origin || !from)
    throw Error("Configure WEB_ORIGIN and MAIL_FROM together");
  if (origin !== "native-only") {
    const web = URL.parse(origin);
    if (
      !web ||
      web.origin !== origin ||
      !(
        web.protocol === "https:" ||
        (web.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(web.hostname))
      )
    )
      throw Error("Invalid WEB_ORIGIN");
  }
  const passkeyOrigin =
    origin === "native-only" ? env.REPTILE_PASSKEY_ORIGIN || null : origin;
  if (
    origin === "native-only" &&
    passkeyOrigin &&
    (URL.parse(passkeyOrigin)?.origin !== passkeyOrigin ||
      !passkeyOrigin.startsWith("https://") ||
      new URL(passkeyOrigin).port)
  )
    throw Error("Invalid REPTILE_PASSKEY_ORIGIN");
  const androidOrigins = (env.REPTILE_ANDROID_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (
    androidOrigins.some(
      (s) => !/^android:apk-key-hash:[A-Za-z0-9_-]{43}$/.test(s),
    )
  )
    throw Error("Invalid REPTILE_ANDROID_ORIGINS");
  return {
    serverName,
    host,
    port,
    databaseUrl,
    auth: {
      clientAddress,
      origin: origin === "native-only" ? null : origin,
      passkeyOrigin,
      androidOrigins,
      mail: mailConfig(env, result.data, from),
      registration,
    },
  };
}
