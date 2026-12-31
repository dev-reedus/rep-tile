import { z } from "zod";
import { connect } from "node:net";
import { operationsSocket } from "./operations.ts";

const socket = connect(operationsSocket);
socket.setTimeout(20000, () => socket.destroy(new Error("timeout")));
try {
  socket.setEncoding("utf8");
  let response = "";
  for await (const chunk of socket) response += String(chunk);
  const { ready, summary, database, alerts } = z
    .object({
      ready: z.boolean(),
      summary: z.string(),
      database: z.string().optional(),
      alerts: z
        .object({
          ready: z.boolean(),
          syncFailures: z.number().int().nonnegative(),
          cleanupFailures: z.number().int().nonnegative(),
        })
        .optional(),
    })
    .parse(JSON.parse(response));
  if (process.argv.includes("--alerts")) {
    if (!alerts) throw new Error("Missing alert metrics");
    console.log(JSON.stringify(alerts));
  } else if (process.argv.includes("--database")) {
    if (!database) throw new Error("Missing database metrics");
    console.log(database);
  } else console.log(summary);
  if (!ready) process.exitCode = 1;
} catch {
  console.error("API status unavailable.");
  process.exitCode = 1;
}
