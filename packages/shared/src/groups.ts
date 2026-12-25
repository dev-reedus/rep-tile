export type GroupLabel = { code: string; size: number };

// Membership is scoped to one ordered routine or workout. A lone survivor
// after a deletion behaves like a single exercise until its partner returns.
export function groupLabels(
  rows: readonly { id: string; group_id: string | null }[],
) {
  const groups = new Map<string, string[]>();
  for (const row of rows) {
    if (!row.group_id) continue;
    const members = groups.get(row.group_id) ?? [];
    members.push(row.id);
    groups.set(row.group_id, members);
  }
  const labels = new Map<string, GroupLabel>();
  let index = 0;
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    let prefix = "";
    for (let n = ++index; n > 0; n = Math.floor((n - 1) / 26))
      prefix = String.fromCharCode(65 + ((n - 1) % 26)) + prefix;
    members.forEach((id, i) =>
      labels.set(id, { code: prefix + String(i + 1), size: members.length }),
    );
  }
  return labels;
}

export type RoundSet = {
  id: string;
  workout_exercise_id: string;
  completed_at: string | null;
};
export type GroupRound = {
  ids: string[];
  complete: boolean;
  next: string | null;
};

/** Live sets in card and set order. Use ordinal indexes because deletes
 * leave gaps in stored positions. Shorter exercises sit out later rounds. */
export function groupRound(
  sets: readonly RoundSet[],
  changed: string,
): GroupRound | null {
  const members = new Map<string, RoundSet[]>();
  for (const set of sets) {
    const rows = members.get(set.workout_exercise_id) ?? [];
    rows.push(set);
    members.set(set.workout_exercise_id, rows);
  }
  const cards = [...members.values()];
  const source = sets.find((s) => s.id === changed);
  if (!source || cards.length < 2) return null;
  const card = members.get(source.workout_exercise_id);
  if (!card) return null;
  const index = card.indexOf(source);
  const round = cards.flatMap((rows) => rows[index] ?? []);
  const at = round.indexOf(source);
  const next = [...round.slice(at + 1), ...round.slice(0, at)].find(
    (s) => !s.completed_at,
  );
  const complete = round.every((s) => s.completed_at !== null);
  // After a complete round, return to the earliest unfinished round.
  let target = next;
  if (complete) {
    let earliest = Infinity;
    for (const rows of cards) {
      const pending = rows.findIndex((s) => !s.completed_at);
      if (pending >= 0 && pending < earliest) {
        earliest = pending;
        target = rows[pending];
      }
    }
  }
  return { ids: round.map((s) => s.id), complete, next: target?.id ?? null };
}
