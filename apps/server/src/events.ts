import type { Writable } from "node:stream";
import manifest from "../package.json" with { type: "json" };

// Contract v1. Only values produced here may cross the logging boundary.
const levels = {
  "api.status.failed": "error",
  "api.started": "info",
  "api.stopped": "info",
  "api.config.failed": "error",
  "api.startup.failed": "error",
  "api.shutdown.failed": "error",
  "db.connection.lost": "error",
  "db.migration.completed": "info",
  "db.migration.failed": "error",
  "db.cleanup.failed": "error",
  "sync.push.failed": "error",
  "sync.pull.failed": "error",
  "account.request.failed": "error",
  "mail.delivery.failed": "error",
} as const;

export type EventName = keyof typeof levels;

function failureCode(event: EventName, error: unknown) {
  if (event === "api.config.failed") return "INVALID_CONFIG";
  // Never stringify the exception, its cause or an unrecognized driver code.
  if (error && typeof error === "object") {
    const code: unknown = Object.getOwnPropertyDescriptor(error, "code")?.value;
    switch (code) {
      case "ESOCKET":
        return event === "mail.delivery.failed"
          ? "MAIL_SOCKET_FAILED"
          : "UNKNOWN";
      case "EAUTH":
        return "MAIL_AUTH_FAILED";
      case "MAIL_REJECTED":
        return "MAIL_REJECTED";
      case "ECONNREFUSED":
        return "CONNECTION_REFUSED";
      case "ECONNRESET":
        return "CONNECTION_RESET";
      case "ETIMEDOUT":
        return "TIMEOUT";
      case "EADDRINUSE":
        return "ADDRESS_IN_USE";
      case "28P01":
        return "DB_AUTH_FAILED";
      case "53300":
        return "DB_CONNECTION_LIMIT";
      case "57014":
        return "DB_QUERY_CANCELLED";
      case "42501":
        return "DB_PERMISSION_DENIED";
      case "UNSAFE_MONITOR":
        return "UNSAFE_MONITOR";
      case "UNSAFE_RUNTIME":
        return "UNSAFE_RUNTIME";
      case "MIGRATION_MISMATCH":
        return "MIGRATION_MISMATCH";
    }
  }
  return "UNKNOWN";
}

const requestIdPattern =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const windowMs = 60_000;
const maxGroups = 8;
type FailureCode = ReturnType<typeof failureCode>;
type Group = { event: EventName; code: FailureCode; repeated: number };

export function createEventWriter(output: Writable) {
  // Retain only allowlisted identifiers and counts, never error objects.
  const groups = new Map<string, Group>();
  let suppressed = 0;
  let timer: NodeJS.Timeout | undefined;
  let failed = false;

  // Fixed totals since startup, independent of the output stream and error windows.
  const denials = {
    invalid: 0,
    unauthorized: 0,
    forbidden: 0,
    conflict: 0,
    rateLimited: 0,
  };
  function countDenial(status: number) {
    switch (status) {
      case 400:
      case 413:
      case 415:
        denials.invalid++;
        break;
      case 401:
        denials.unauthorized++;
        break;
      case 403:
        denials.forbidden++;
        break;
      case 409:
        denials.conflict++;
        break;
      case 429:
        denials.rateLimited++;
        break;
    }
  }

  function reset() {
    clearTimeout(timer);
    timer = undefined;
    groups.clear();
    suppressed = 0;
  }

  output.on("error", () => {
    failed = true;
    reset();
  });

  function emit(
    entry:
      | {
          event: EventName;
          code?: FailureCode;
          repeated?: number;
          requestId?: string;
          durationMs?: number;
        }
      | { event: "log.throttled"; suppressed: number },
  ) {
    if (failed || !output.writable || output.writableNeedDrain) return;
    try {
      const record = {
        schema: 1,
        time: new Date().toISOString(),
        version: manifest.version,
        level: entry.event === "log.throttled" ? "warn" : levels[entry.event],
        ...entry,
      };
      output.write(JSON.stringify(record) + "\n");
    } catch {
      // A broken sink must never break service or recursively log its own error.
    }
  }

  function flush() {
    for (const group of groups.values()) {
      if (group.repeated > 0) emit(group);
    }
    if (suppressed > 0) emit({ event: "log.throttled", suppressed });
    reset();
  }

  function write(
    event: EventName,
    error?: unknown,
    requestId?: string,
    durationMs?: number,
  ) {
    if (
      failed ||
      !output.writable ||
      output.writableNeedDrain ||
      typeof event !== "string" ||
      !Object.hasOwn(levels, event)
    )
      return;
    if (levels[event] === "info") {
      emit({ event });
      return;
    }
    let code: FailureCode;
    try {
      code = failureCode(event, error);
    } catch {
      // Even inspecting a property descriptor can throw on a proxy.
      code = "UNKNOWN";
    }
    // Always report fatal startup and shutdown failures, even mid-storm.
    if (event.startsWith("api.") || event === "db.migration.failed") {
      emit({ event, code });
      return;
    }

    const key = event + ":" + code;
    const group = groups.get(key);
    if (group) {
      group.repeated++;
    } else if (groups.size === maxGroups) {
      suppressed++;
    } else {
      timer ??= setTimeout(flush, windowMs).unref();
      groups.set(key, { event, code, repeated: 0 });
      // Only the first event in a window carries correlation metadata.
      emit({
        event,
        code,
        requestId:
          typeof requestId === "string" && requestIdPattern.test(requestId)
            ? requestId
            : undefined,
        durationMs:
          typeof durationMs === "number" &&
          Number.isFinite(durationMs) &&
          durationMs >= 0
            ? Math.round(durationMs)
            : undefined,
      });
    }
  }

  return Object.assign(write, {
    flush,
    countDenial,
    denialCounts: () => ({ ...denials }),
  });
}

export const logEvent = createEventWriter(process.stdout);
