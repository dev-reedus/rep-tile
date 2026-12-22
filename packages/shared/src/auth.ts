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
