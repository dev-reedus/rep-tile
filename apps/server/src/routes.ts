import { rateLimitKey, type ClientAddressPolicy } from "./clientAddress.ts";
import { logEvent } from "./events.ts";
import { timingSafeEqual } from "node:crypto";
import type { RegistrationPolicy } from "./config.ts";
import { exportDiary } from "./export.ts";
import {
  beginLogin,
  passkeyLogin,
  beginEnrollment,
  confirmed,
  enroll,
  listKeys,
  assertion,
  enrollment,
  relyingParty,
} from "./passkeys.ts";
import { SyncPush, PasskeyRename, PasskeyRemove } from "@reptile/shared";
import { push, pull } from "./syncStore.ts";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import type { Pool } from "pg";
import {
  AuthToken,
  DeleteAccount,
  CompleteChallenge,
  VerifyRegistration,
  EmailRequest,
  LoginRequest,
  NativeRefresh,
  WebRefresh,
} from "@reptile/shared";
import type { SendMail } from "./mail.ts";
import {
  digest,
  deleteAccount,
  account,
  complete,
  issueCode,
  login,
  redeem,
} from "./authStore.ts";

export type AuthOptions = {
  events?: typeof logEvent;
  clientAddress?: ClientAddressPolicy;
  registration?: RegistrationPolicy;
  pool: Pool;
  origin: string | null;
  passkeyOrigin?: string | null;
  androidOrigins?: string[];
  send: SendMail;
};
const nativeOrigins = ["capacitor://localhost", "https://localhost"];
const native = (req: FastifyRequest) =>
  req.headers["x-reptile-client"] === "native";
const cookieName = "__Host-reptile";
const settings = {
  httpOnly: true,
  secure: true,
  sameSite: "strict",
  path: "/",
} as const;
const unauthorized = (reply: FastifyReply) =>
  reply.code(401).send({ error: "unauthorized" });
const invalid = (reply: FastifyReply) =>
  reply.code(400).send({ error: "invalid_request" });
function respond(
  req: FastifyRequest,
  reply: FastifyReply,
  session: Awaited<ReturnType<typeof login>>,
) {
  if (!session) return unauthorized(reply);
  if (native(req)) return reply.send(session);
  const { refreshToken, ...body } = session;
  return reply
    .setCookie(cookieName, refreshToken, { ...settings, maxAge: 30 * 86400 })
    .send(body);
}

export async function authRoutes(
  app: FastifyInstance,
  {
    pool,
    events = logEvent,
    clientAddress,
    origin,
    passkeyOrigin = origin,
    androidOrigins = [],
    send,
    registration = { mode: "open" },
  }: AuthOptions,
) {
  // Include accepted mail requests too. Delivery completes after the 202.
  app.addHook("onRequest", async (req, reply) => {
    reply.header("X-Request-ID", req.id);
  });
  app.addHook("onResponse", async (_req, reply) => {
    events.countDenial(reply.statusCode);
  });
  await app.register(cookie);
  await app.register(cors, {
    origin: origin === null ? nativeOrigins : [origin, ...nativeOrigins],
    credentials: true,
    exposedHeaders: ["X-Request-ID"],
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Reptile-Client"],
  });
  await app.register(rateLimit, {
    max: 30,
    timeWindow: "1 minute",
    keyGenerator: clientAddress ? rateLimitKey(clientAddress) : undefined,
  });
  app.setErrorHandler((error: Error & { statusCode?: number }, req, reply) => {
    const status = error.statusCode ?? 500;
    if (status >= 500) {
      const route = req.routeOptions.url;
      const event =
        route === "/sync/push"
          ? "sync.push.failed"
          : route === "/sync/pull"
            ? "sync.pull.failed"
            : "account.request.failed";
      events(event, error, req.id, reply.elapsedTime);
    }
    void reply.code(status).send({
      error:
        status === 429
          ? "rate_limited"
          : status >= 500
            ? "unavailable"
            : "invalid_request",
    });
  });
  app.addHook("onRequest", async (req, reply) => {
    if (req.method !== "POST") return;
    // Cookie requests must originate from our own web UI. Native requests
    // never read or write browser cookies and require a non-simple header.
    const source = req.headers.origin;
    const allowed = native(req)
      ? source === undefined || nativeOrigins.includes(source)
      : origin !== null && source === origin;
    if (!allowed) return reply.code(403).send({ error: "forbidden" });
  });
  function bearer(req: FastifyRequest) {
    const token = AuthToken.safeParse(
      /^Bearer (\S+)$/i.exec(req.headers.authorization ?? "")?.[1],
    );
    return token.success ? token.data : undefined;
  }
  function authenticated(req: FastifyRequest) {
    const token = bearer(req);
    return token ? account(pool, token) : undefined;
  }
  const syncOptions = {
    config: { rateLimit: { max: 180, timeWindow: "1 minute" } },
  };
  app.post("/sync/push", syncOptions, async (req, reply) => {
    const user = await authenticated(req);
    if (!user) return unauthorized(reply);
    const parsed = SyncPush.safeParse(req.body);
    if (!parsed.success) return invalid(reply);
    const result = await push(pool, user.id, parsed.data);
    if (!result) return reply.code(409).send({ error: "invalid_cursor" });
    return reply.send(result);
  });
  app.get<{ Querystring: { since?: unknown } }>(
    "/sync/pull",
    syncOptions,
    async (req, reply) => {
      const user = await authenticated(req);
      if (!user) return unauthorized(reply);
      const since = req.query.since;
      if (
        typeof since !== "string" ||
        !/^\d+$/.test(since) ||
        !Number.isSafeInteger(Number(since))
      )
        return invalid(reply);
      const page = await pull(pool, user.id, Number(since));
      if (!page) return reply.code(409).send({ error: "invalid_cursor" });
      return reply.send(page);
    },
  );

  const sensitive = {
    bodyLimit: 4096,
    config: {
      rateLimit: {
        max: 10,
        timeWindow: "1 minute",
        groupId: "credentials",
      },
    },
  };
  app.get(
    "/account/export",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const user = await authenticated(req);
      if (!user) return unauthorized(reply);
      const file = await exportDiary(pool, user.id);
      if (!file) return reply.code(409).send({ error: "incomplete_diary" });
      return reply
        .header(
          "Content-Disposition",
          'attachment; filename="reptile-server.json"',
        )
        .send(file);
    },
  );
  app.post("/account/delete", sensitive, async (req, reply) => {
    const token = bearer(req);
    if (!token) return unauthorized(reply);
    const result = DeleteAccount.safeParse(req.body);
    if (!result.success) return invalid(reply);
    const status = await deleteAccount(pool, token, result.data.password);
    if (status === "expired") return unauthorized(reply);
    if (status === "incorrect")
      return reply.code(403).send({ error: "incorrect_password" });
    if (!native(req)) reply.clearCookie(cookieName, settings);
    return reply.code(204).send();
  });
  // Strip invitation data before validation or handing a request to mail/storage.
  // Apply the current policy to both halves of signup, including outstanding codes.
  function checkRegistration(
    req: FastifyRequest,
    reply: FastifyReply,
    done: () => void,
  ) {
    if (registration.mode === "closed")
      return void reply.code(403).send({ error: "registration_closed" });
    if (registration.mode !== "invite") {
      done();
      return;
    }
    if (req.body && typeof req.body === "object" && "inviteCode" in req.body) {
      const { inviteCode, ...body } = req.body;
      req.body = body;
      if (typeof inviteCode === "string") {
        const supplied = Buffer.from(inviteCode);
        const expected = Buffer.from(registration.code);
        if (
          supplied.length === expected.length &&
          timingSafeEqual(supplied, expected)
        ) {
          done();
          return;
        }
      }
    }
    void reply.code(403).send({ error: "invitation_required" });
  }
  for (const purpose of ["verify", "reset"] as const) {
    const options =
      purpose === "verify"
        ? { ...sensitive, preHandler: checkRegistration }
        : sensitive;
    app.post(
      purpose === "verify" ? "/auth/register" : "/auth/forgot",
      options,
      async (req, reply) => {
        const data = EmailRequest.safeParse(req.body);
        if (!data.success) return invalid(reply);
        const message = await issueCode(pool, { ...data.data, purpose });
        // Waiting for provider delivery here would expose whether an account exists.
        if (message) {
          const requestId = req.id;
          const started = performance.now();
          void send(message).catch((error: unknown) => {
            events(
              "mail.delivery.failed",
              error,
              requestId,
              performance.now() - started,
            );
          });
        }
        return reply.code(202).send({ status: "accepted" });
      },
    );
    app.post("/auth/" + purpose, options, async (req, reply) => {
      if (purpose === "verify") {
        const data = VerifyRegistration.safeParse(req.body);
        if (!data.success || !(await complete(pool, { purpose, ...data.data })))
          return invalid(reply);
      } else {
        const data = CompleteChallenge.safeParse(req.body);
        if (!data.success || !(await complete(pool, { purpose, ...data.data })))
          return invalid(reply);
      }
      return reply.code(204).send();
    });
  }
  const rp = relyingParty(passkeyOrigin);
  if (rp && passkeyOrigin) {
    const expected = {
      expectedRPID: rp,
      expectedOrigin: [passkeyOrigin, ...androidOrigins],
    };
    const proof = { ...sensitive, bodyLimit: 65536 };
    app.post("/auth/passkeys/login/options", sensitive, async (_req, reply) =>
      reply.send(await beginLogin(pool, rp)),
    );
    app.post("/auth/passkeys/login", proof, async (req, reply) => {
      const parsed = assertion.safeParse(req.body);
      if (!parsed.success) return invalid(reply);
      return respond(
        req,
        reply,
        await passkeyLogin(pool, expected, parsed.data),
      );
    });
    app.get("/auth/passkeys", async (req, reply) => {
      const user = await authenticated(req);
      if (!user) return unauthorized(reply);
      return reply.send(await listKeys(pool, user.id, rp));
    });
    app.post("/auth/passkeys/add/options", sensitive, async (req, reply) => {
      const token = bearer(req);
      if (!token) return unauthorized(reply);
      const parsed = DeleteAccount.safeParse(req.body);
      if (!parsed.success) return invalid(reply);
      const user = await confirmed(pool, token, parsed.data.password);
      if (user === null) return unauthorized(reply);
      if (!user) return reply.code(403).send({ error: "incorrect_password" });
      const options = await beginEnrollment(pool, rp, user);
      return options ? reply.send(options) : unauthorized(reply);
    });
    app.post("/auth/passkeys/add", proof, async (req, reply) => {
      const token = bearer(req);
      if (!token) return unauthorized(reply);
      const parsed = enrollment.safeParse(req.body);
      if (
        !parsed.success ||
        !(await enroll(pool, expected, token, parsed.data))
      )
        return invalid(reply);
      return reply.code(204).send();
    });
    app.post("/auth/passkeys/rename", sensitive, async (req, reply) => {
      const user = await authenticated(req);
      if (!user) return unauthorized(reply);
      const parsed = PasskeyRename.safeParse(req.body);
      if (!parsed.success) return invalid(reply);
      const result = await pool.query(
        "UPDATE passkeys SET label=$1 WHERE id=$2 AND user_id=$3 AND rp_id=$4",
        [parsed.data.label, parsed.data.id, user.id, rp],
      );
      return result.rowCount ? reply.code(204).send() : invalid(reply);
    });
    app.post("/auth/passkeys/remove", sensitive, async (req, reply) => {
      const token = bearer(req);
      if (!token) return unauthorized(reply);
      const parsed = PasskeyRemove.safeParse(req.body);
      if (!parsed.success) return invalid(reply);
      const user = await confirmed(pool, token, parsed.data.password);
      if (user === null) return unauthorized(reply);
      if (!user) return reply.code(403).send({ error: "incorrect_password" });
      const result = await pool.query(
        "DELETE FROM passkeys WHERE id=$1 AND user_id=$2 AND rp_id=$3 AND EXISTS (SELECT FROM auth_sessions WHERE id=$4 AND access_hash=$5 AND access_expires_at>now() AND expires_at>now())",
        [parsed.data.id, user.id, rp, user.session, digest(token)],
      );
      return result.rowCount ? reply.code(204).send() : invalid(reply);
    });
  }
  app.post("/auth/login", sensitive, async (req, reply) => {
    const data = LoginRequest.safeParse(req.body);
    if (!data.success) return invalid(reply);
    return respond(
      req,
      reply,
      await login(pool, data.data.email, data.data.password),
    );
  });
  for (const route of ["/refresh", "/logout"]) {
    app.post("/auth" + route, { bodyLimit: 4096 }, async (req, reply) => {
      const parsed = native(req)
        ? NativeRefresh.safeParse(req.body)
        : WebRefresh.safeParse(req.body ?? {});
      if (!parsed.success) return invalid(reply);
      const token = AuthToken.safeParse(
        "refreshToken" in parsed.data
          ? parsed.data.refreshToken
          : req.cookies[cookieName],
      );
      const session = token.success
        ? await redeem(pool, token.data, route === "/logout")
        : null;
      if (route === "/logout") {
        if (!native(req)) reply.clearCookie(cookieName, settings);
        return reply.code(204).send();
      }
      return respond(req, reply, session);
    });
  }
  app.get("/auth/me", async (req, reply) => {
    const user = await authenticated(req);
    if (!user) return unauthorized(reply);
    return reply.send(user);
  });
}
