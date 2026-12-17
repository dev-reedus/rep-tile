import { authRoutes, type AuthOptions } from "./routes.ts";
import Fastify from "fastify";

export function createServer(
  checkDatabase: () => Promise<void>,
  auth?: AuthOptions,
) {
  const server = Fastify({ logger: false, bodyLimit: 1024 * 1024 });
  server.addHook("onRequest", async (_req, reply) => {
    reply
      .header("Cache-Control", "no-store")
      .header("X-Content-Type-Options", "nosniff")
      .header("Referrer-Policy", "no-referrer");
  });
  server.get("/health", async (_req, reply) => {
    try {
      await checkDatabase();
      return { status: "ok" };
    } catch {
      return reply.code(503).send({ status: "unavailable" });
    }
  });
  if (auth) void server.register(authRoutes, { prefix: "/auth", ...auth });
  return server;
}
