/** Ready-made plans offered under "New routine"; each makes the user's own routines. */
export type StarterId = "fullBody" | "upperLower" | "pushPullLegs";

export type StarterItem = { slug: string; sets: number; reps: number };
export type StarterRoutine = {
  nameKey: string;
  items: readonly StarterItem[];
};

const i = (slug: string, sets: number, reps: number): StarterItem => ({
  slug,
  sets,
  reps,
});

export const STARTERS: Record<StarterId, readonly StarterRoutine[]> = {
  fullBody: [
    {
      nameKey: "routines.starters.fullBody",
      items: [
        i("barbell-back-squat", 3, 5),
        i("barbell-bench-press", 3, 5),
        i("barbell-row", 3, 8),
        i("overhead-press", 2, 10),
        i("romanian-deadlift", 2, 10),
        i("hanging-leg-raise", 2, 12),
      ],
    },
  ],
  upperLower: [
    {
      nameKey: "routines.starters.upper",
      items: [
        i("barbell-bench-press", 3, 5),
        i("barbell-row", 3, 8),
        i("overhead-press", 2, 8),
        i("lat-pulldown", 2, 10),
        i("dumbbell-curl", 2, 12),
        i("triceps-pushdown", 2, 12),
      ],
    },
    {
      nameKey: "routines.starters.lower",
      items: [
        i("barbell-back-squat", 3, 5),
        i("romanian-deadlift", 3, 8),
        i("leg-press", 2, 12),
        i("lying-leg-curl", 2, 12),
        i("standing-calf-raise", 3, 12),
      ],
    },
  ],
  pushPullLegs: [
    {
      nameKey: "routines.starters.push",
      items: [
        i("barbell-bench-press", 3, 5),
        i("overhead-press", 3, 8),
        i("incline-dumbbell-press", 2, 10),
        i("dumbbell-lateral-raise", 3, 15),
        i("triceps-pushdown", 2, 12),
        i("overhead-triceps-extension", 2, 12),
      ],
    },
    {
      nameKey: "routines.starters.pull",
      items: [
        i("pull-up", 3, 8),
        i("barbell-row", 3, 8),
        i("seated-cable-row", 2, 10),
        i("face-pull", 2, 15),
        i("barbell-curl", 2, 10),
        i("hammer-curl", 2, 12),
      ],
    },
    {
      nameKey: "routines.starters.legs",
      items: [
        i("barbell-back-squat", 3, 5),
        i("romanian-deadlift", 3, 8),
        i("leg-press", 2, 12),
        i("leg-extension", 2, 12),
        i("seated-leg-curl", 2, 12),
        i("seated-calf-raise", 3, 12),
      ],
    },
  ],
};
