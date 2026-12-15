import type { StatsSet } from "../stats-set.ts";

let n = 0;

/** A completed working set of 100 kg × 5, overridable per field. */
export function mkSet(patch: Partial<StatsSet> = {}): StatsSet {
  n += 1;
  return {
    id: `set-${String(n)}`,
    set_type: "working",
    weight_value: 100,
    weight_unit: "kg",
    reps: 5,
    completed_at: "2026-12-15T10:00:00.000Z",
    deleted_at: null,
    ...patch,
  };
}
