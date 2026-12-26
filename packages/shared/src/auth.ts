import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const AuthToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const EmailRequest = z.strictObject({
  email,
  language: z.enum(["en", "it"]).default("en"),
});
export const CompleteChallenge = z.strictObject({
  token: AuthToken,
  password: z
    .string()
    .max(256)
    .refine((value) => Array.from(value).length >= 15),
});
export const VerifyRegistration = CompleteChallenge.extend({
  email,
  token: z.string().regex(/^[0-9]{6}$/),
});
export const LoginRequest = z.strictObject({
  email,
  password: z.string().min(1).max(256),
});
export const NativeRefresh = z.strictObject({ refreshToken: AuthToken });
export const WebRefresh = z.strictObject({});
export const AuthSession = z.strictObject({
  accessToken: AuthToken,
  expiresIn: z.int().positive(),
  refreshToken: AuthToken.optional(),
});

export const DeleteAccount = LoginRequest.pick({ password: true });

export const PasskeyLabel = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[^\p{Cc}]+$/u);
export const PasskeyId = z.base64url().min(1).max(1400);
export const PasskeyList = z.array(
  z.object({ id: PasskeyId, label: PasskeyLabel, createdAt: z.iso.datetime() }),
);
export const PasskeyRename = z.strictObject({
  id: PasskeyId,
  label: PasskeyLabel,
});
export const PasskeyRemove = DeleteAccount.extend({ id: PasskeyId });
const credential = z.object({ id: PasskeyId, type: z.literal("public-key") });
export const PasskeyCreation = z.object({
  challenge: AuthToken,
  rp: z.object({ id: z.string(), name: z.string() }),
  user: z.object({
    id: z.base64url(),
    name: z.string(),
    displayName: z.string(),
  }),
  pubKeyCredParams: z.array(
    z.object({ alg: z.int(), type: z.literal("public-key") }),
  ),
  authenticatorSelection: z.object({
    residentKey: z.literal("required"),
    requireResidentKey: z.literal(true),
    userVerification: z.literal("required"),
  }),
  excludeCredentials: z.array(credential),
  timeout: z.number(),
  attestation: z.literal("none"),
});
export const PasskeyRequest = z.object({
  challenge: AuthToken,
  rpId: z.string(),
  timeout: z.number(),
  userVerification: z.literal("required"),
});
