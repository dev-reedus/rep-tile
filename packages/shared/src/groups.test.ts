import { expect, it } from "vitest";
import { groupLabels, groupRound } from "./groups.ts";

it("labels groups in current order and ignores lone survivors", () => {
  const rows = ["alone", "x", "y", "x", "x", "y"].map((group_id, i) => ({
    id: String(i),
    group_id,
  }));
  expect([...groupLabels(rows).values()]).toEqual([
    { size: 3, code: "A1" },
    { size: 3, code: "A2" },
    { size: 3, code: "A3" },
    { size: 2, code: "B1" },
    { size: 2, code: "B2" },
  ]);
});

function round(done: string[], changed: string) {
  return groupRound(
    ["a1", "a2", "a3", "b1", "c1", "c2"].map((id) => ({
      id,
      workout_exercise_id: id.charAt(0),
      completed_at: done.includes(id) ? "done" : null,
    })),
    changed,
  );
}
it("wraps for out-of-order taps and advances to the next round only after all members finish", () => {
  expect(round(["c1"], "c1")).toEqual({
    ids: ["a1", "b1", "c1"],
    complete: false,
    next: "a1",
  });
  expect(round(["a1", "c1"], "a1")?.next).toBe("b1");
  expect(round(["a1", "b1", "c1"], "b1")).toMatchObject({
    complete: true,
    next: "a2",
  });
});
it("omits exhausted cards and rests even on a final solo round", () => {
  const first = ["a1", "b1", "c1", "a2"];
  expect(round(first, "a2")).toEqual({
    ids: ["a2", "c2"],
    complete: false,
    next: "c2",
  });
  expect(round([...first, "c2", "a3"], "a3")).toEqual({
    ids: ["a3"],
    complete: true,
    next: null,
  });
});
