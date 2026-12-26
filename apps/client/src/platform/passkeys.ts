import { Capacitor } from "@capacitor/core";
import { Passkeys } from "@capawesome/capacitor-passkeys";
import { PasskeyCreation, PasskeyRequest } from "@reptile/shared";

// A custom API must never be able to ask the app for another site's passkey.
export function passkeyDomain(server: string, native: boolean) {
  if (!native)
    return typeof window !== "undefined" &&
      window.isSecureContext &&
      typeof window.PublicKeyCredential !== "undefined"
      ? window.location.hostname
      : null;
  const domain: unknown = import.meta.env.VITE_PASSKEY_RP_ID;
  return server === import.meta.env.VITE_API_ORIGIN &&
    typeof domain === "string" &&
    domain
    ? domain
    : null;
}

export async function supportsPasskeys(android: boolean) {
  if (!Capacitor.isNativePlatform()) return true;
  if (Capacitor.getPlatform() === "android" && !android) return false;
  return (await Passkeys.isAvailable()).isAvailable;
}

export async function registerKey(rp: string, raw: unknown) {
  const options = PasskeyCreation.parse(raw);
  if (options.rp.id !== rp) throw Error("Wrong passkey domain");
  return {
    challenge: options.challenge,
    credential: await Passkeys.createPasskey(options),
  };
}

export async function authenticateKey(rp: string, raw: unknown) {
  const options = PasskeyRequest.parse(raw);
  if (options.rpId !== rp) throw Error("Wrong passkey domain");
  return {
    challenge: options.challenge,
    credential: await Passkeys.getPasskey(options),
  };
}
