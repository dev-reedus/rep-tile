import { z } from "zod";
import { connect } from "node:net";
import { operationsSocket } from "./operations.ts";

const socket = connect(operationsSocket);
socket.setTimeout(20000, () => socket.destroy(new Error("timeout")));
try {
  socket.setEncoding("utf8");
  let response = "";
  for await (const chunk of socket) response += String(chunk);
  const { ready, summary } = z
    .object({ ready: z.boolean(), summary: z.string() })
    .parse(JSON.parse(response));
  console.log(summary);
  if (!ready) process.exitCode = 1;
} catch {
  console.error("API status unavailable.");
  process.exitCode = 1;
}
