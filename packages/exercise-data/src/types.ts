import type { Equipment, Muscle } from "@reptile/shared";

/** How a set of this exercise is measured. */
export type TrackingType =
  | "weight_reps"
  | "bodyweight_reps"
  | "assisted_reps"
  | "duration"
  | "distance_duration";

export type Delt = "front_delts" | "side_delts" | "rear_delts";

/** One library exercise. The id is permanent: never change or reuse it. */
export type CatalogExercise = {
  id: string;
  slug: string;
  names: { en: string; it: string };
  aliases: { en: string[]; it: string[] };
  equipment: Equipment;
  primary: Muscle[];
  secondary: Muscle[];
  /** Dataset terms grouped under broader regions or absent from the map. */
  unmappedMuscles: string[];
  tracking: TrackingType;
  defaultRestSec: number;
  media?: {
    provider: "gymvisual" | "movekit";
    stillBytes?: number;
    /** Set when the clip shows the nearest similar exercise, not this one. */
    variantOf?: { en: string; it: string };
    mediaId: string;
    /** File names under /exercises/. */
    still: string;
    video: string;
    videoBytes: number;
  };
};
