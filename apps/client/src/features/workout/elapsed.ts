/** `m:ss` under an hour, `h:mm:ss` from one hour. Negative counts as zero. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  if (h === 0) return `${String(m)}:${ss}`;
  return `${String(h)}:${String(m).padStart(2, "0")}:${ss}`;
}
