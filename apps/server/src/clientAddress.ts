import { isIP } from "node:net";
import { normalizeIP } from "@fastify/rate-limit";
import type { FastifyRequest } from "fastify";

export type ClientAddressPolicy = {
  peers: ReadonlySet<string>;
  header: "cf-connecting-ip" | "x-forwarded-for" | "x-real-ip";
};

function literal(value: unknown): value is string {
  // One bare address. No zone IDs, port numbers, chains or duplicate values.
  return typeof value === "string" && !value.includes("%") && isIP(value) !== 0;
}

export function clientAddressPolicy(
  env: NodeJS.ProcessEnv,
): ClientAddressPolicy | undefined {
  const addresses = env.REPTILE_TRUSTED_PROXIES?.trim();
  const header = env.REPTILE_CLIENT_IP_HEADER?.trim().toLowerCase();
  if (!addresses && !header) return undefined;
  if (
    !addresses ||
    (header !== "cf-connecting-ip" &&
      header !== "x-forwarded-for" &&
      header !== "x-real-ip")
  )
    throw Error(
      "Set REPTILE_TRUSTED_PROXIES and REPTILE_CLIENT_IP_HEADER together",
    );

  const peers = new Set<string>();
  for (const address of addresses.split(",")) {
    const peer = address.trim();
    if (!literal(peer)) throw Error("Invalid REPTILE_TRUSTED_PROXIES");
    // Match the exact socket peer, even on an IPv6 network.
    const normalized = normalizeIP(peer, 128);
    if (normalized === "::" || normalized === "0.0.0.0")
      throw Error("Invalid REPTILE_TRUSTED_PROXIES");
    peers.add(normalized);
  }
  return { peers, header };
}

// Only the limiter uses this identity. Fastify keeps its direct peer, host
// and protocol semantics for authentication, origins and passkeys.
export function rateLimitKey(policy: ClientAddressPolicy) {
  return (req: FastifyRequest) => {
    const peer = req.raw.socket.remoteAddress;
    if (!literal(peer)) return "unknown-peer";
    const value = req.headers[policy.header];
    const trusted = policy.peers.has(normalizeIP(peer, 128));
    // Keep the plugin's default IPv4 and IPv6 /64 client grouping.
    return normalizeIP(trusted && literal(value) ? value : peer);
  };
}
