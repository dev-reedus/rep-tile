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

const upperPower: StarterRoutine = {
  nameKey: "routines.starters.upperPower",
  items: [
    i("barbell-bench-press", 3, 5),
    i("barbell-row", 3, 5),
    i("overhead-press", 3, 6),
    i("lat-pulldown", 3, 8),
    i("barbell-curl", 2, 8),
    i("triceps-pushdown", 2, 8),
  ],
};
const lowerPower: StarterRoutine = {
  nameKey: "routines.starters.lowerPower",
  items: [
    i("barbell-back-squat", 3, 5),
    i("barbell-deadlift", 2, 5),
    i("leg-press", 3, 8),
    i("lying-leg-curl", 3, 8),
    i("standing-calf-raise", 3, 10),
  ],
};
const lowerHypertrophy: StarterRoutine = {
  nameKey: "routines.starters.lowerHypertrophy",
  items: [
    i("leg-press", 3, 12),
    i("romanian-deadlift", 3, 10),
    i("leg-extension", 3, 12),
    i("seated-leg-curl", 3, 12),
    i("seated-calf-raise", 3, 15),
  ],
};

const legs: StarterRoutine = {
  nameKey: "routines.starters.legs",
  items: [
    i("barbell-back-squat", 3, 5),
    i("romanian-deadlift", 3, 8),
    i("leg-press", 2, 12),
    i("leg-extension", 2, 12),
    i("seated-leg-curl", 2, 12),
    i("seated-calf-raise", 3, 12),
  ],
};

// Editable starting points with fixed targets. Progression is up to the lifter.
export const STARTERS = {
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
        i("movekit-dumbbell-seated-overhead-tricep-extension", 2, 12),
      ],
    },
    {
      nameKey: "routines.starters.pull",
      items: [
        i("pull-up", 3, 8),
        i("barbell-row", 3, 8),
        i("movekit-machine-seated-cable-row", 2, 10),
        i("face-pull", 2, 15),
        i("barbell-curl", 2, 10),
        i("hammer-curl", 2, 12),
      ],
    },
    legs,
  ],
  fiveByFive: [
    {
      nameKey: "routines.starters.fiveA",
      items: [
        i("barbell-back-squat", 5, 5),
        i("barbell-bench-press", 5, 5),
        i("barbell-row", 5, 5),
      ],
    },
    {
      nameKey: "routines.starters.fiveB",
      items: [
        i("barbell-back-squat", 5, 5),
        i("overhead-press", 5, 5),
        i("barbell-deadlift", 1, 5),
      ],
    },
  ],
  phul: [
    upperPower,
    lowerPower,
    {
      nameKey: "routines.starters.upperHypertrophy",
      items: [
        i("incline-dumbbell-press", 3, 10),
        i("movekit-machine-seated-cable-row", 3, 10),
        i("lat-pulldown", 3, 12),
        i("dumbbell-lateral-raise", 3, 15),
        i("dumbbell-curl", 3, 12),
        i("movekit-dumbbell-seated-overhead-tricep-extension", 3, 12),
      ],
    },
    lowerHypertrophy,
  ],
  phat: [
    upperPower,
    lowerPower,
    {
      nameKey: "routines.starters.backShoulders",
      items: [
        i("barbell-row", 3, 8),
        i("lat-pulldown", 3, 12),
        i("movekit-machine-seated-cable-row", 3, 12),
        i("overhead-press", 3, 10),
        i("dumbbell-lateral-raise", 3, 15),
        i("face-pull", 3, 15),
      ],
    },
    lowerHypertrophy,
    {
      nameKey: "routines.starters.chestArms",
      items: [
        i("barbell-bench-press", 3, 8),
        i("incline-dumbbell-press", 3, 12),
        i("barbell-curl", 3, 10),
        i("triceps-pushdown", 3, 12),
        i("hammer-curl", 2, 12),
        i("movekit-dumbbell-seated-overhead-tricep-extension", 2, 12),
      ],
    },
  ],
  dumbbell: [
    {
      nameKey: "routines.starters.dumbbell",
      items: [
        i("dumbbell-squat", 3, 10),
        i("dumbbell-bench-press", 3, 10),
        i("dumbbell-incline-row", 3, 10),
        i("dumbbell-deadlift", 3, 10),
        i("dumbbell-lateral-raise", 2, 12),
      ],
    },
  ],
  arnold: [
    {
      nameKey: "routines.starters.chestBack",
      items: [
        i("barbell-bench-press", 3, 8),
        i("barbell-row", 3, 8),
        i("incline-dumbbell-press", 3, 10),
        i("lat-pulldown", 3, 10),
      ],
    },
    {
      nameKey: "routines.starters.shouldersArms",
      items: [
        i("overhead-press", 3, 8),
        i("dumbbell-lateral-raise", 3, 12),
        i("barbell-curl", 3, 10),
        i("triceps-pushdown", 3, 10),
        i("hammer-curl", 2, 12),
        i("movekit-dumbbell-seated-overhead-tricep-extension", 2, 12),
      ],
    },
    legs,
  ],
  bodyPart: [
    {
      nameKey: "routines.starters.chest",
      items: [
        i("barbell-bench-press", 4, 6),
        i("incline-dumbbell-press", 3, 10),
        i("dumbbell-decline-bench-press", 3, 12),
      ],
    },
    {
      nameKey: "routines.starters.back",
      items: [
        i("pull-up", 3, 8),
        i("barbell-row", 3, 8),
        i("movekit-machine-seated-cable-row", 3, 12),
        i("face-pull", 3, 15),
      ],
    },
    legs,
    {
      nameKey: "routines.starters.shoulders",
      items: [
        i("overhead-press", 4, 8),
        i("dumbbell-lateral-raise", 3, 12),
        i("face-pull", 3, 15),
      ],
    },
    {
      nameKey: "routines.starters.arms",
      items: [
        i("barbell-curl", 3, 10),
        i("triceps-pushdown", 3, 10),
        i("hammer-curl", 3, 12),
        i("movekit-dumbbell-seated-overhead-tricep-extension", 3, 12),
      ],
    },
  ],
} satisfies Record<string, readonly StarterRoutine[]>;
export type StarterId = keyof typeof STARTERS;
export const STARTER_IDS = Object.keys(STARTERS) as StarterId[];

export const STARTER_INFO = {
  fullBody: { weekly: 2, level: "beginner", goal: "mixed" },
  upperLower: { weekly: 2, level: "beginner", goal: "mixed" },
  pushPullLegs: { weekly: 3, level: "intermediate", goal: "growth" },
  fiveByFive: { weekly: 3, level: "beginner", goal: "strength" },
  phul: { weekly: 4, level: "intermediate", goal: "mixed" },
  phat: { weekly: 5, level: "advanced", goal: "mixed" },
  dumbbell: { weekly: 2, level: "beginner", goal: "growth" },
  arnold: { weekly: 6, level: "advanced", goal: "growth" },
  bodyPart: { weekly: 5, level: "intermediate", goal: "growth" },
} satisfies Record<
  StarterId,
  {
    weekly: number;
    level: "beginner" | "intermediate" | "advanced";
    goal: "mixed" | "growth" | "strength";
  }
>;
