import { randomUUID } from "node:crypto";
import { relyingParty } from "./passkeys.ts";
import { API_VERSION, ServerInfo } from "@reptile/shared";
import manifest from "../package.json" with { type: "json" };
import { authRoutes, type AuthOptions } from "./routes.ts";
import Fastify from "fastify";

export function createServer(
  checkDatabase: () => Promise<void>,
  auth?: AuthOptions,
  serverName = "RepTile",
) {
  const server = Fastify({
    logger: false,
    bodyLimit: 1024 * 1024,
    // Never use an inbound header as a diagnostic identifier.
    requestIdHeader: false,
    genReqId: () => randomUUID(),
  });
  server.addHook("onRequest", async (_req, reply) => {
    reply
      .header("Cache-Control", "no-store")
      .header("X-Content-Type-Options", "nosniff")
      .header("Referrer-Policy", "no-referrer");
  });
  const accounts = auth !== undefined;
  const rp = auth && relyingParty(auth.passkeyOrigin ?? auth.origin);
  const info = ServerInfo.parse({
    service: "reptile",
    name: serverName,
    version: manifest.version,
    apiVersion: API_VERSION,
    features: {
      accounts,
      ...(rp
        ? { passkeys: { rp, android: !!auth.androidOrigins?.length } }
        : {}),
      registration: accounts && auth.registration?.mode !== "closed",
      invitationRequired: auth?.registration?.mode === "invite",
      sync: accounts,
      accountDeletion: accounts,
    },
  });
  server.get("/server/info", (_req, reply) =>
    reply.header("Access-Control-Allow-Origin", "*").send(info),
  );
  server.get("/health", async (_req, reply) => {
    try {
      await checkDatabase();
      return { status: "ok" };
    } catch {
      return reply.code(503).send({ status: "unavailable" });
    }
  });
  if (auth) void server.register(authRoutes, auth);
  return server;
}
