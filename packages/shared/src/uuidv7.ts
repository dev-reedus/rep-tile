export type UuidV7Options = {
  /** Milliseconds since the Unix epoch. Default: Date.now. */
  now?: () => number;
  /** Returns `bytes` random bytes. Default: crypto.getRandomValues. */
  random?: (bytes: number) => Uint8Array;
};

const defaultRandom = (bytes: number): Uint8Array =>
  globalThis.crypto.getRandomValues(new Uint8Array(bytes));

/** RFC 9562 UUID version 7: 48-bit ms timestamp, then random bits. */
export function uuidv7(opts: UuidV7Options = {}): string {
  const now = opts.now ?? Date.now;
  const random = opts.random ?? defaultRandom;

  const bytes = random(16).slice(0, 16);
  // The timestamp needs 48 bits, past the 32 that bitwise operators handle.
  let ts = Math.floor(now());
  for (let i = 5; i >= 0; i--) {
    bytes[i] = ts % 256;
    ts = Math.floor(ts / 256);
  }
  bytes[6] = 0x70 | ((bytes[6] ?? 0) & 0x0f); // version 7
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f); // RFC variant

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const UUID_V7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isUuidV7(s: string): boolean {
  return UUID_V7.test(s);
}
