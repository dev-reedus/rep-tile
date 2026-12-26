import { verify } from "@node-rs/argon2";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import {
  AuthToken,
  PasskeyLabel,
  PasskeyId,
  PasskeyCreation,
  PasskeyRequest,
} from "@reptile/shared";
import type { Pool } from "pg";
import { z } from "zod";
import { createSession, digest } from "./authStore.ts";
import { transaction } from "./transaction.ts";

export function relyingParty(origin: string | null) {
  if (!origin) return null;
  const host = new URL(origin).hostname;
  return host === "localhost" || (host.includes(".") && !/^[\d.]+$/.test(host))
    ? host
    : null;
}

const base = z.object({
  id: PasskeyId,
  rawId: PasskeyId,
  type: z.literal("public-key"),
});
const encoded = z.base64url().min(1);
export const enrollment = z.object({
  challenge: AuthToken,
  label: PasskeyLabel,
  credential: base.extend({
    response: z.object({ clientDataJSON: encoded, attestationObject: encoded }),
  }),
});
export const assertion = z.object({
  challenge: AuthToken,
  credential: base.extend({
    response: z.object({
      clientDataJSON: encoded,
      authenticatorData: encoded,
      signature: encoded,
      userHandle: encoded,
    }),
  }),
});

export async function confirmed(pool: Pool, access: string, password: string) {
  const {
    rows: [row],
  } = await pool.query<{
    session: string;
    id: string;
    email: string;
    password_hash: string;
  }>(
    `SELECT s.id AS session,u.id,u.email,u.password_hash FROM auth_sessions s JOIN users u ON u.id=s.user_id
 WHERE s.access_hash=$1 AND s.expires_at>now() AND s.access_expires_at>now()`,
    [digest(access)],
  );
  if (!row) return null;
  if (!(await verify(row.password_hash, password))) return false;
  return { session: row.session, id: row.id, email: row.email };
}

export async function listKeys(pool: Pool, id: string, rp: string) {
  const { rows } = await pool.query<{
    id: string;
    label: string;
    createdAt: Date;
  }>(
    `SELECT id,label,created_at AS "createdAt" FROM passkeys WHERE user_id=$1 AND rp_id=$2 ORDER BY created_at,id`,
    [id, rp],
  );
  return rows;
}

export async function beginEnrollment(
  pool: Pool,
  rp: string,
  user: { id: string; email: string; session: string },
) {
  const keys = await listKeys(pool, user.id, rp);
  const options = PasskeyCreation.parse(
    await generateRegistrationOptions({
      rpName: "RepTile",
      rpID: rp,
      userName: user.email,
      userDisplayName: user.email,
      userID: Buffer.from(user.id),
      attestationType: "none",
      authenticatorSelection: {
        residentKey: "required",
        requireResidentKey: true,
        userVerification: "required",
      },
      excludeCredentials: keys.map(({ id }) => ({ id })),
    }),
  );
  const result = await pool.query(
    "INSERT INTO passkey_challenges(challenge,session_id) SELECT $1,id FROM auth_sessions WHERE id=$2 AND expires_at>now() AND access_expires_at>now()",
    [options.challenge, user.session],
  );
  return result.rowCount ? options : null;
}

type Expected = { expectedRPID: string; expectedOrigin: string[] };
export async function enroll(
  pool: Pool,
  expected: Expected,
  access: string,
  input: z.infer<typeof enrollment>,
) {
  const { credential, challenge, label } = input;
  const {
    rows: [row],
  } = await pool.query<{ session_id: string }>(
    `DELETE FROM passkey_challenges c USING auth_sessions s
 WHERE c.challenge=$1 AND c.expires_at>now() AND c.session_id=s.id AND s.access_hash=$2 AND s.access_expires_at>now() AND s.expires_at>now() RETURNING c.session_id`,
    [challenge, digest(access)],
  );
  if (!row || credential.id !== credential.rawId) return false;
  const result = await verifyRegistrationResponse({
    ...expected,
    expectedChallenge: challenge,
    requireUserVerification: true,
    response: { ...credential, clientExtensionResults: {} },
  }).catch(() => null);
  if (!result?.verified) return false;
  const key = result.registrationInfo.credential;
  if (key.id !== credential.id) return false;
  // Lock against password reset and check the same live session again after verification.
  return transaction(pool, async (tx) => {
    const {
      rows: [owner],
    } = await tx.query<{ id: string }>(
      `SELECT u.id FROM users u JOIN auth_sessions s ON s.user_id=u.id WHERE s.id=$1 AND s.access_hash=$2 AND s.expires_at>now() AND s.access_expires_at>now() FOR SHARE OF u,s`,
      [row.session_id, digest(access)],
    );
    if (!owner) return false;
    const inserted = await tx.query(
      "INSERT INTO passkeys(id,user_id,rp_id,public_key,counter,label) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING",
      [
        key.id,
        owner.id,
        expected.expectedRPID,
        Buffer.from(key.publicKey),
        key.counter,
        label,
      ],
    );
    return inserted.rowCount === 1;
  });
}

export async function beginLogin(pool: Pool, rp: string) {
  const options = PasskeyRequest.parse(
    await generateAuthenticationOptions({
      rpID: rp,
      userVerification: "required",
    }),
  );
  await pool.query("INSERT INTO passkey_challenges(challenge) VALUES($1)", [
    options.challenge,
  ]);
  return options;
}

export async function passkeyLogin(
  pool: Pool,
  expected: Expected,
  input: z.infer<typeof assertion>,
) {
  const { challenge, credential } = input;
  const consumed = await pool.query(
    "DELETE FROM passkey_challenges WHERE challenge=$1 AND session_id IS NULL AND expires_at>now()",
    [challenge],
  );
  if (!consumed.rowCount || credential.id !== credential.rawId) return null;
  const {
    rows: [key],
  } = await pool.query<{
    user_id: string;
    public_key: Buffer;
    counter: string;
  }>(
    "SELECT user_id,public_key,counter FROM passkeys WHERE id=$1 AND rp_id=$2",
    [credential.id, expected.expectedRPID],
  );
  if (
    !key ||
    credential.response.userHandle !==
      Buffer.from(key.user_id).toString("base64url")
  )
    return null;
  const result = await verifyAuthenticationResponse({
    ...expected,
    expectedChallenge: challenge,
    requireUserVerification: true,
    response: { ...credential, clientExtensionResults: {} },
    credential: {
      id: credential.id,
      publicKey: new Uint8Array(key.public_key),
      counter: Number(key.counter),
    },
  }).catch(() => null);
  if (!result?.verified) return null;
  return transaction(pool, async (tx) => {
    const user = await tx.query(
      "SELECT FROM users WHERE id=$1 AND email_verified_at IS NOT NULL FOR SHARE",
      [key.user_id],
    );
    if (!user.rowCount) return null;
    const updated = await tx.query(
      "UPDATE passkeys SET counter=$1 WHERE id=$2 AND user_id=$3 AND counter=$4 AND public_key=$5 AND rp_id=$6",
      [
        result.authenticationInfo.newCounter,
        credential.id,
        key.user_id,
        key.counter,
        key.public_key,
        expected.expectedRPID,
      ],
    );
    if (!updated.rowCount) return null;
    return createSession(tx, key.user_id);
  });
}
