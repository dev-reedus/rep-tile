import { expect, it } from "vitest";
import { readWorkoutCsv } from "./workoutCsv.ts";

const strong =
  "Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE";
it("parses a legacy Strong export preserving multiline notes and unknown units", () => {
  const file = readWorkoutCsv(
    "\uFEFF" +
      strong +
      '\r\n2025-03-10 09:00:00,"A, B",1h 2m 3s,Curl,W,10.5,12,0,0,"slow\n""down""",Great,7\r\n2025-03-10 09:00:00,"A, B",1h 2m 3s,Curl,F,20,8,0,0,,Great,',
  );
  expect(file).toMatchObject({
    source: "Strong",
    unit: null,
    hasRpe: true,
    invalid: [],
  });
  const w = file?.workouts[0];
  expect(w).toMatchObject({
    day: "2025-03-10",
    title: "A, B",
    notes: ["Great"],
  });
  expect(Date.parse(w?.end ?? "") - Date.parse(w?.start ?? "")).toBe(3723000);
  expect(w?.exercises.get("Curl")).toMatchObject({
    notes: ['slow\n"down"'],
    sets: [
      { type: "warmup", weight: 10.5 },
      { type: "failure", reps: 8 },
    ],
  });
});
it("handles Strong semicolons, decimal commas, notes and timer metadata", () => {
  const file =
    readWorkoutCsv(`"Workout #";"Date";"Workout Name";"Duration (sec)";"Exercise Name";"Set Order";"Weight (kg)";"Reps";"RPE";"Distance (meters)";"Seconds";"Notes";"Workout Notes"
1;2025-10-10 13:15;A;1200;Curl;Rest Timer;;;;;60;;
1;2025-10-10 13:15;A;1200;Curl;Note;;;;;;Slow;
1;2025-10-10 13:15;A;1200;Curl;D;10,5;12;;;;;Good`);
  expect(file).toMatchObject({ unit: "kg", ignored: 2, invalid: [] });
  expect(file?.workouts[0]?.exercises.get("Curl")).toMatchObject({
    notes: ["Slow"],
    sets: [{ type: "drop", weight: 10.5 }],
  });
});
it("reads Hevy dates, timed distance sets and metadata", () => {
  const file =
    readWorkoutCsv(`title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe
Run,"12 Feb 2026, 11:50 PM","13 Feb 2026, 00:20",Night,Jog,,Easy,0,normal,,,4.2,1800,`);
  expect(file).toMatchObject({
    source: "Hevy",
    distanceUnit: "km",
    invalid: [],
  });
  const w = file?.workouts[0];
  expect(w?.day).toBe("2026-02-12");
  expect(Date.parse(w?.end ?? "") - Date.parse(w?.start ?? "")).toBe(1800000);
  expect(w?.exercises.get("Jog")?.sets).toMatchObject([
    { seconds: 1800, distance: 4.2, reps: null },
  ]);
});
it("rejects unrelated or broken files and reports bad dates, weights and reps", () => {
  expect(readWorkoutCsv("date,workout,exercise")).toBeNull();
  expect(readWorkoutCsv(strong + '\n"broken')).toBeNull();
  const file = readWorkoutCsv(
    strong +
      `\n2026-02-30 10:00,A,5m,Curl,1,1,2,,,,,
2026-02-01 10:00,A,5m,Curl,1,oops,3,,,,,
2026-02-01 10:00,A,5m,Curl,1,40,2.1,,,,,
2026-02-01 10:00,A,5m,Curl,1,40,2,,,,,`,
  );
  expect(file?.invalid).toEqual([2, 3, 4]);
  expect(file?.workouts).toHaveLength(1);
});
