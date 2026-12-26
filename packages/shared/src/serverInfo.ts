import { z } from "zod";

// Increment for incompatible protocol changes, independently of server releases.
export const API_VERSION = 1;
export const ServerName = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\p{Cc}]+$/u);
export const ServerInfo = z.object({
  service: z.literal("reptile"),
  name: ServerName,
  version: z.string().min(1).max(64),
  apiVersion: z.number().int().positive(),
  features: z.object({
    accounts: z.boolean(),
    passkeys: z
      .object({ rp: z.string().min(1), android: z.boolean() })
      .optional(),
    registration: z.boolean(),
    invitationRequired: z.boolean().optional(),
    sync: z.boolean(),
    accountDeletion: z.boolean(),
  }),
});
export type ServerInfo = z.infer<typeof ServerInfo>;
