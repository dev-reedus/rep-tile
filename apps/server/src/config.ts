import { ServerName } from "@reptile/shared";
import { z } from "zod";

const config = z.object({
  REPTILE_SERVER_NAME: ServerName.default("RepTile"),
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
  if (origin === undefined && key === undefined && from === undefined)
    return { serverName, host, port, databaseUrl, auth: undefined };
  if (origin === "native-only" && key && from)
    return {
      serverName,
      host,
      port,
      databaseUrl,
      auth: { origin: null, key, from },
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
  return { serverName, host, port, databaseUrl, auth: { origin, key, from } };
}
