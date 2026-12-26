import { transaction } from "./transaction.ts";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import type { Pool, PoolClient } from "pg";
import type { Challenge } from "./mail.ts";

const token = () => randomBytes(32).toString("base64url");
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
// @node-rs/argon2 defaults to Argon2id and generates an independent salt.
const passwordHash = (password: string) =>
  hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const ACCESS_SECONDS = 600;

export async function issueCode(pool: Pool, request: Omit<Challenge, "token">) {
  const registration = request.purpose === "verify";
  const value = registration
    ? String(randomInt(1_000_000)).padStart(6, "0")
    : token();
  // Short codes need a salted, expensive hash. Reset tokens retain 256 bits of entropy.
  const key = registration ? await passwordHash(value) : digest(value);
  const result = await pool.query(
    `
 INSERT INTO auth_codes(email,purpose,token_hash,expires_at,user_id)
 SELECT $1::text,$2::text,$3,now()+CASE WHEN $2='verify' THEN interval '10 minutes' ELSE interval '15 minutes' END,account.id
 FROM (SELECT (SELECT id FROM users WHERE lower(email)=$1) AS id) account
 WHERE (account.id IS NOT NULL) = ($2='reset')
 ON CONFLICT(email,purpose) DO UPDATE SET token_hash=excluded.token_hash,user_id=excluded.user_id,
 attempts=0,issued_at=now(),expires_at=excluded.expires_at
 WHERE auth_codes.issued_at <= now()-interval '1 minute'`,
    [request.email, request.purpose, key],
  );
  return result.rowCount === 1 ? { ...request, token: value } : null;
}

export async function complete(
  pool: Pool,
  request:
    | { purpose: "verify"; email: string; token: string; password: string }
    | { purpose: "reset"; token: string; password: string },
) {
  const { purpose, token: code, password } = request;
  let key: string;
  if (request.purpose === "verify") {
    // Reserve a try atomically before doing any expensive work. A resend
    // replaces the salted hash, so an in-flight check cannot consume a new code.
    const {
      rows: [attempt],
    } = await pool.query<{ token_hash: string }>(
      `UPDATE auth_codes SET attempts=attempts+1
       WHERE email=$1 AND purpose='verify' AND expires_at>now() AND attempts<5
         AND token_hash LIKE '$argon2id%'
       RETURNING token_hash`,
      [request.email],
    );
    if (!attempt || !(await verify(attempt.token_hash, code))) return false;
    key = attempt.token_hash;
  } else {
    key = digest(code);
    const valid = await pool.query(
      "SELECT FROM auth_codes WHERE token_hash=$1 AND purpose=$2 AND expires_at>now()",
      [key, purpose],
    );
    if (!valid.rowCount) return false;
  }
  const encoded = await passwordHash(password);
  return transaction(pool, async (tx) => {
    const {
      rows: [challenge],
    } = await tx.query<{ email: string; user_id: string | null }>(
      "DELETE FROM auth_codes WHERE token_hash=$1 AND purpose=$2 AND expires_at>now() RETURNING email,user_id",
      [key, purpose],
    );
    if (!challenge) return false;
    if (purpose === "verify") {
      const inserted = await tx.query(
        "INSERT INTO users(email,password_hash,email_verified_at) VALUES ($1,$2,now()) ON CONFLICT DO NOTHING",
        [challenge.email, encoded],
      );
      return inserted.rowCount === 1;
    }
    const {
      rows: [user],
    } = await tx.query<{ id: string }>(
      "UPDATE users SET password_hash=$2 WHERE id=$1 AND lower(email)=$3 RETURNING id",
      [challenge.user_id, encoded, challenge.email],
    );
    if (!user) return false;
    await tx.query("DELETE FROM auth_sessions WHERE user_id=$1", [user.id]);
    await tx.query("DELETE FROM passkeys WHERE user_id=$1", [user.id]);
    return true;
  });
}

async function newRefresh(tx: PoolClient, id: string, accessToken: string) {
  const refreshToken = token();
  await tx.query(
    "INSERT INTO auth_refresh(token_hash,session_id) VALUES($1,$2)",
    [digest(refreshToken), id],
  );
  return { accessToken, refreshToken, expiresIn: ACCESS_SECONDS };
}

// Lazily initialized for processes that only run the offline app or tests.
let dummy: Promise<string> | undefined;
export async function login(pool: Pool, email: string, password: string) {
  dummy ??= passwordHash(token());
  const {
    rows: [user],
  } = await pool.query<{ id: string; password_hash: string }>(
    "SELECT id,password_hash FROM users WHERE lower(email)=$1 AND email_verified_at IS NOT NULL",
    [email],
  );
  const matches = await verify(user?.password_hash ?? (await dummy), password);
  if (!user || !matches) return null;
  return transaction(pool, async (tx) => {
    // A concurrent reset must either invalidate this login or revoke its session.
    const current = await tx.query(
      "SELECT FROM users WHERE id=$1 AND password_hash=$2 FOR SHARE",
      [user.id, user.password_hash],
    );
    if (!current.rowCount) return null;
    return createSession(tx, user.id);
  });
}

export async function createSession(tx: PoolClient, userId: string) {
  const access = token();
  const {
    rows: [session],
  } = await tx.query<{ id: string }>(
    "INSERT INTO auth_sessions(user_id,access_hash,access_expires_at) VALUES($1,$2,now()+$3 * interval '1 second') RETURNING id",
    [userId, digest(access), ACCESS_SECONDS],
  );
  if (!session) throw Error("Session insert failed");
  return newRefresh(tx, session.id, access);
}

export function redeem(pool: Pool, refresh: string, logout: boolean) {
  const key = digest(refresh);
  return transaction(pool, async (tx) => {
    const {
      rows: [session],
    } = await tx.query<{ id: string }>(
      `SELECT s.id FROM auth_sessions s JOIN auth_refresh r ON r.session_id=s.id
 WHERE r.token_hash=$1 AND s.expires_at>now() FOR UPDATE OF s`,
      [key],
    );
    if (!session) return null;
    const used = await tx.query(
      "UPDATE auth_refresh SET consumed=true WHERE token_hash=$1 AND NOT consumed",
      [key],
    );
    if (logout || !used.rowCount) {
      await tx.query("DELETE FROM auth_sessions WHERE id=$1", [session.id]);
      return null;
    }
    const access = token();
    await tx.query(
      "UPDATE auth_sessions SET access_hash=$1, access_expires_at=now()+$2 * interval '1 second' WHERE id=$3",
      [digest(access), ACCESS_SECONDS, session.id],
    );
    return newRefresh(tx, session.id, access);
  });
}

export async function account(pool: Pool, access: string) {
  const {
    rows: [user],
  } = await pool.query<{ id: string; email: string }>(
    `SELECT u.id,u.email FROM users u JOIN auth_sessions s ON u.id=s.user_id
 WHERE s.access_hash=$1 AND s.access_expires_at>now() AND s.expires_at>now()`,
    [digest(access)],
  );
  return user;
}

export async function pruneExpired(pool: Pool) {
  await pool.query("DELETE FROM passkey_challenges WHERE expires_at<=now()");
  await pool.query("DELETE FROM auth_codes WHERE expires_at<=now()");
  await pool.query("DELETE FROM auth_sessions WHERE expires_at<=now()");
}

// Re-check the session and password hash at deletion time. A concurrent
// reset, sign-out or session rotation must invalidate the confirmation.
export async function deleteAccount(
  pool: Pool,
  access: string,
  password: string,
) {
  const key = digest(access);
  const {
    rows: [user],
  } = await pool.query<{ id: string; password_hash: string }>(
    `SELECT u.id,u.password_hash FROM users u JOIN auth_sessions s ON u.id=s.user_id
 WHERE s.access_hash=$1 AND s.access_expires_at>now() AND s.expires_at>now()`,
    [key],
  );
  if (!user) return "expired";
  if (!(await verify(user.password_hash, password))) return "incorrect";
  const deleted = await pool.query(
    `DELETE FROM users u WHERE u.id=$1 AND u.password_hash=$2 AND EXISTS (
 SELECT FROM auth_sessions s WHERE s.user_id=u.id AND s.access_hash=$3 AND s.access_expires_at>now() AND s.expires_at>now())`,
    [user.id, user.password_hash, key],
  );
  return deleted.rowCount ? "deleted" : "expired";
}
