/** Logs a failed native call once per kind; a failed alert never breaks logging. */
const warned = new Set<string>();
export function warnOnce(kind: string, error: unknown): void {
  if (warned.has(kind)) return;
  warned.add(kind);
  console.warn(`[platform] ${kind} failed`, error);
}
