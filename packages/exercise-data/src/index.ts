import { SEED_EXERCISES, type SeedExercise } from "./exercises.ts";

export { SEED_EXERCISES, type SeedExercise };
export { HOW_TO, howToFor, type HowTo } from "./howto.ts";

export const SEED_BY_ID: ReadonlyMap<string, SeedExercise> = new Map(
  SEED_EXERCISES.map((e) => [e.id, e]),
);
