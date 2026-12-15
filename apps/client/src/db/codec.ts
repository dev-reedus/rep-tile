import type { Row, SqlValue } from "./driver.ts";
import type { TableSpec } from "./tables.ts";

export function encodeValue(
  spec: TableSpec,
  column: string,
  value: unknown,
): SqlValue {
  if (spec.json.includes(column)) return JSON.stringify(value);
  if (spec.bool.includes(column)) return value === true ? 1 : 0;
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "number") return value;
  throw new TypeError(`Cannot store ${typeof value} in ${spec.name}.${column}`);
}

/** Validated row → SQL values, in spec column order. */
export function encodeRow(
  spec: TableSpec,
  row: Record<string, unknown>,
): SqlValue[] {
  return spec.columns.map((c) => encodeValue(spec, c, row[c]));
}

/** SQL row → validated domain row. */
export function decodeRow(spec: TableSpec, raw: Row): unknown {
  const obj: Record<string, unknown> = {};
  for (const c of spec.columns) {
    const v = raw[c] ?? null;
    if (spec.json.includes(c))
      obj[c] = typeof v === "string" ? JSON.parse(v) : v;
    else if (spec.bool.includes(c)) obj[c] = v === 1;
    else obj[c] = v;
  }
  return spec.schema.parse(obj);
}

/** ISO timestamp → millisecond-precision UTC ISO, so text order = time order. */
export function normalizeTimestamps(
  spec: TableSpec,
  row: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...row };
  for (const c of spec.timestamps) {
    const v = out[c];
    if (typeof v !== "string") continue;
    const ms = Date.parse(v);
    if (!Number.isNaN(ms)) out[c] = new Date(ms).toISOString();
  }
  return out;
}

/** Decodes many rows; a row that fails is reported and skipped. */
export function decodeRows(
  spec: TableSpec,
  rows: readonly Row[],
  onInvalid: (table: string, raw: unknown, error: unknown) => void,
): unknown[] {
  const out: unknown[] = [];
  for (const raw of rows) {
    try {
      out.push(decodeRow(spec, raw));
    } catch (error) {
      onInvalid(spec.name, raw, error);
    }
  }
  return out;
}
