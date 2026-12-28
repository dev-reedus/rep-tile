import {
  exerciseKindOf,
  type Exercise,
  type ExerciseKind,
} from "@reptile/shared";
import {
  canonicalId,
  CATALOG_BY_ID,
  isCarry,
  timedMode,
} from "@reptile/exercise-data";
export function exerciseKindFor(
  exercise: Pick<Exercise, "equipment" | "id">,
): ExerciseKind {
  switch (CATALOG_BY_ID.get(canonicalId(exercise.id))?.tracking) {
    case "assisted_reps":
    case "bodyweight_reps":
      return "bodyweight";
    case "weight_reps":
      return "weighted";
    default:
      return exerciseKindOf(exercise.equipment);
  }
}
// Existing farmer walks recorded in reps remain editable in their original unit.
export function setMode(
  id: string,
  set: { reps: number | null; duration_sec?: number | null | undefined },
) {
  return isCarry(id) && set.reps != null && set.duration_sec == null
    ? null
    : timedMode(id);
}
