import type { Equipment } from "./schemas.ts";

/** Bodyweight exercises store added load only; no e1RM or weight PRs. */
export type ExerciseKind = "weighted" | "bodyweight";

export function exerciseKindOf(equipment: Equipment): ExerciseKind {
  return equipment === "bodyweight" ? "bodyweight" : "weighted";
}
