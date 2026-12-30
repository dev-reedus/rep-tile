import type { Writable } from "node:stream";
import manifest from "../package.json" with { type: "json" };

// Contract v1. Only values produced here may cross the logging boundary.
const levels = {
  "api.started": "info",
  "api.stopped": "info",
  "api.config.failed": "error",
  "api.startup.failed": "error",
  "api.shutdown.failed": "error",
  "db.connection.lost": "error",
  "db.migration.completed": "info",
  "db.migration.failed": "error",
  "db.cleanup.failed": "error",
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
      case "MIGRATION_MISMATCH":
        return "MIGRATION_MISMATCH";
    }
  }
  return "UNKNOWN";
}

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
      | { event: EventName; code?: FailureCode; repeated?: number }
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

  function write(event: EventName, error?: unknown) {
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
      emit({ event, code });
    }
  }

  return Object.assign(write, { flush });
}

export const logEvent = createEventWriter(process.stdout);
