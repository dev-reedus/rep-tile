import { z } from "zod";

const config = z.object({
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
  const { HOST: host, PORT: port, DATABASE_URL: databaseUrl } = result.data;
  return { host, port, databaseUrl };
}
