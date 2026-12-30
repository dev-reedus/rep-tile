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

export function createEventWriter(output: Writable) {
  // One writer per stream. Drop diagnostics while the pipe is full or broken.
  let failed = false;
  output.on("error", () => {
    failed = true;
  });

  return (event: EventName, error?: unknown) => {
    if (
      failed ||
      !output.writable ||
      output.writableNeedDrain ||
      typeof event !== "string" ||
      !Object.hasOwn(levels, event)
    )
      return;
    try {
      const level = levels[event];
      const record = {
        schema: 1,
        time: new Date().toISOString(),
        version: manifest.version,
        level,
        event,
        code: level === "error" ? failureCode(event, error) : undefined,
      };
      output.write(JSON.stringify(record) + "\n");
    } catch {
      // A broken sink must never break service or recursively log its own error.
    }
  };
}

export const logEvent = createEventWriter(process.stdout);
