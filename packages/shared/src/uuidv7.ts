export type UuidV7Options = {
  /** Milliseconds since the Unix epoch. Default: Date.now. */
  now?: () => number;
  /** Returns `bytes` random bytes. Default: crypto.getRandomValues. */
  random?: (bytes: number) => Uint8Array;
};

const MAX_TIMESTAMP = 2 ** 48 - 1;

type CryptoLike = { getRandomValues(array: Uint8Array): Uint8Array };

function defaultRandom(bytes: number): Uint8Array {
  // Typed locally so this package doesn't need DOM or Node global types.
  const api = (globalThis as { crypto?: CryptoLike }).crypto;
  if (api === undefined)
    throw new Error("crypto.getRandomValues is not available");
  return api.getRandomValues(new Uint8Array(bytes));
}

function writeTimestamp(bytes: Uint8Array, ts: number): void {
  // 48 bits, past the 32 that bitwise operators handle.
  let rest = ts;
  for (let i = 5; i >= 0; i--) {
    bytes[i] = rest % 256;
    rest = Math.floor(rest / 256);
  }
}

/**
 * Adds 1 to the 74 random bits (bytes 6–15 minus version/variant bits).
 * Returns false on overflow.
 */
function incrementRandom(bytes: Uint8Array): boolean {
  for (let i = 15; i >= 9; i--) {
    const b = bytes[i] ?? 0;
    if (b < 0xff) {
      bytes[i] = b + 1;
      return true;
    }
    bytes[i] = 0;
  }
  const b8 = bytes[8] ?? 0;
  if ((b8 & 0x3f) < 0x3f) {
    bytes[8] = b8 + 1;
    return true;
  }
  bytes[8] = 0x80;
  const b7 = bytes[7] ?? 0;
  if (b7 < 0xff) {
    bytes[7] = b7 + 1;
    return true;
  }
  bytes[7] = 0;
  const b6 = bytes[6] ?? 0;
  if ((b6 & 0x0f) < 0x0f) {
    bytes[6] = b6 + 1;
    return true;
  }
  bytes[6] = 0x70;
  return false;
}

function format(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Returns a generator of RFC 9562 UUID v7 ids (48-bit ms timestamp, then
 * random bits). Ids from one generator are strictly increasing: within the
 * same millisecond, or if the clock goes backwards, the previous id's random
 * part is incremented instead of drawing new bits.
 */
export function createUuidV7(opts: UuidV7Options = {}): () => string {
  const now = opts.now ?? Date.now;
  const random = opts.random ?? defaultRandom;
  let lastTs = -1;
  let last: Uint8Array | null = null;

  const fresh = (ts: number): Uint8Array => {
    const r = random(16);
    if (r.length < 16) {
      throw new RangeError(
        `random() returned ${String(r.length)} bytes, need 16`,
      );
    }
    const bytes = r.slice(0, 16);
    writeTimestamp(bytes, ts);
    bytes[6] = 0x70 | ((bytes[6] ?? 0) & 0x0f); // version 7
    bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f); // RFC variant
    return bytes;
  };

  return () => {
    const ts = Math.floor(now());
    if (!Number.isFinite(ts) || ts < 0 || ts > MAX_TIMESTAMP) {
      throw new RangeError(`Timestamp out of range for UUID v7: ${String(ts)}`);
    }

    let bytes: Uint8Array;
    if (last !== null && ts <= lastTs) {
      bytes = last.slice();
      if (!incrementRandom(bytes)) {
        // 74-bit counter exhausted: borrow the next millisecond.
        if (lastTs + 1 > MAX_TIMESTAMP)
          throw new RangeError("UUID v7 timestamp overflow");
        lastTs += 1;
        bytes = fresh(lastTs);
      }
    } else {
      lastTs = ts;
      bytes = fresh(ts);
    }
    last = bytes;
    return format(bytes);
  };
}

/** Default monotonic generator using the system clock and crypto. */
export const uuidv7: () => string = createUuidV7();

const UUID_V7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isUuidV7(s: string): boolean {
  return UUID_V7.test(s);
}
