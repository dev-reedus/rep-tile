import type { SetType } from "./schemas.ts";
import type { WeightUnit } from "./units.ts";

export type CsvSet = {
  type: SetType;
  weight: number | null;
  unit: WeightUnit | null;
  distanceUnit: CsvDiary["distanceUnit"];
  reps: number | null;
  seconds: number | null;
  distance: number | null;
};
export type CsvExercise = {
  group: string | null;
  name: string;
  notes: string[];
  sets: CsvSet[];
};
export type CsvWorkout = {
  start: string;
  end: string;
  day: string;
  title: string | null;
  notes: string[];
  exercises: Map<string, CsvExercise>;
};
export type CsvDiary = {
  source: "Strong" | "Hevy";
  unit: WeightUnit | null;
  distanceUnit: "m" | "km" | "mi" | null;
  workouts: CsvWorkout[];
  invalid: number[];
  ignored: number;
  hasRpe: boolean;
};

// Parse quoted fields (including embedded line breaks) without splitting notes
// on delimiters. Reject broken quoting rather than shifting columns.
function* records(text: string, sep: string) {
  let row: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === undefined) throw new Error("Unclosed CSV field");
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === sep || c === "\n" || c === "\r" || c === undefined) {
      row.push(field);
      field = "";
      closed = false;
      if (c !== sep) {
        if (row.some((v) => v.trim())) yield row;
        row = [];
        if (c === "\r" && text[i + 1] === "\n") i++;
      }
    } else if (c === '"' && !field && !closed) quoted = true;
    else if (closed || c === '"') throw new Error("Invalid CSV quoting");
    else field += c;
  }
}

const months = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
const italian = [
  "gen",
  "feb",
  "mar",
  "apr",
  "mag",
  "giu",
  "lug",
  "ago",
  "set",
  "ott",
  "nov",
  "dic",
];

// Both apps export wall-clock times. Read them in the importing device's
// local zone and validate components so invalid dates cannot roll forward.
function timestamp(raw: string) {
  const named = /^(\d{1,2})\s+([a-zA-Z]+)\.?\s+(\d{4}),?\s+(.+)$/.exec(raw);
  if (named) {
    const month = named[2]?.slice(0, 3).toLowerCase() ?? "";
    raw =
      String(named[3]) +
      "-" +
      String(1 + Math.max(months.indexOf(month), italian.indexOf(month))) +
      "-" +
      String(named[1]) +
      " " +
      String(named[4]);
  }
  const m =
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:\s*([ap]m))?$/i.exec(
      raw,
    );
  if (!m) return null;
  const year = Number(m[1]),
    month = Number(m[2]),
    day = Number(m[3]),
    min = Number(m[5]),
    sec = Number(m[6] ?? 0);
  let hour = Number(m[4]);
  if (m[7]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (m[7].toLowerCase() === "pm" ? 12 : 0);
  }
  const date = new Date(year, month - 1, day, hour, min, sec);
  if (
    year < 1000 ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    min > 59 ||
    sec > 59
  )
    return null;
  return {
    time: date.getTime(),
    day: [
      String(year),
      String(month).padStart(2, "0"),
      String(day).padStart(2, "0"),
    ].join("-"),
  };
}

export function distanceMetres(
  distance: number,
  unit: NonNullable<CsvDiary["distanceUnit"]>,
) {
  return Math.max(
    1,
    Math.round(
      distance * (unit === "km" ? 1000 : unit === "mi" ? 1609.344 : 1),
    ),
  );
}

function duration(s: string) {
  if (/^\d+(?:\.0+)?$/.test(s)) return Number(s);
  const clock = /^(\d+):(\d{2}):(\d{2})$/.exec(s);
  if (clock && (Number(clock[2]) > 59 || Number(clock[3]) > 59)) return NaN;
  const m = clock ?? /^(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)?$/i.exec(s);
  if (!m) return NaN;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

function numeric(s: string) {
  if (!s) return null;
  return /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(s)
    ? Number(s.replace(",", "."))
    : NaN;
}
function setType(s: string): SetType | null {
  if (/^(?:\d+|normal|working|regular)$/.test(s)) return "working";
  if (/^(w|warm[ -]?up)$/.test(s)) return "warmup";
  if (/^(d|drop(?:[ _-]?set)?)$/.test(s)) return "drop";
  if (/^(f|failure)$/.test(s)) return "failure";
  return null;
}
function addNote(notes: string[], note: string) {
  if (note && !notes.includes(note)) notes.push(note);
}

export function readWorkoutCsv(input: string): CsvDiary | null {
  try {
    const text = input.trimStart();
    const header = text.split(/[\r\n]/, 1)[0] ?? "";
    const rows = records(text, header.includes(";") ? ";" : ",");
    const first = rows.next();
    if (first.done) return null;
    const columns = first.value.map((v) => v.trim().toLowerCase());
    if (new Set(columns).size !== columns.length) return null;
    const has = (...names: string[]) => names.every((n) => columns.includes(n));
    const hevy = has(
      "title",
      "start_time",
      "end_time",
      "exercise_title",
      "set_index",
      "set_type",
      "reps",
    );
    if (
      !hevy &&
      !has("date", "workout name", "exercise name", "set order", "reps")
    )
      return null;
    const weightName = [
      "weight_kg",
      "weight_lbs",
      "weight_lb",
      "weight (kg)",
      "weight (lbs)",
      "weight (lb)",
      "weight",
    ].find((n) => has(n));
    if (!weightName) return null;
    const distanceName = [
      "distance_km",
      "distance_miles",
      "distance_m",
      "distance (meters)",
      "distance (km)",
      "distance (miles)",
      "distance",
    ].find((n) => has(n));
    const result: CsvDiary = {
      source: hevy ? "Hevy" : "Strong",
      unit:
        weightName === "weight"
          ? null
          : weightName.includes("kg")
            ? "kg"
            : "lb",
      distanceUnit:
        distanceName === "distance"
          ? null
          : distanceName?.includes("km")
            ? "km"
            : distanceName?.includes("mile")
              ? "mi"
              : "m",
      workouts: [],
      invalid: [],
      ignored: 0,
      hasRpe: false,
    };
    const sessions = new Map<string, CsvWorkout>();
    let index = 1;
    for (const fields of rows) {
      index++;
      const get = (key: string) => fields[columns.indexOf(key)]?.trim() ?? "";
      const order = get(hevy ? "set_type" : "set order").toLowerCase();
      const name = get(hevy ? "exercise_title" : "exercise name");
      if (order === "rest timer" || name.toLowerCase() === "rest timer") {
        result.ignored++;
        continue;
      }
      const start = timestamp(get(hevy ? "start_time" : "date"));
      const end = hevy
        ? timestamp(get("end_time"))?.time
        : (start?.time ?? 0) +
          1000 *
            duration(
              get("duration (sec)") ||
                get("duration (seconds)") ||
                get("workout duration") ||
                get("duration"),
            );
      if (
        fields.length !== columns.length ||
        !start ||
        end === undefined ||
        !Number.isFinite(end) ||
        end < start.time ||
        end > 253402300799999 ||
        !name
      ) {
        result.invalid.push(index);
        continue;
      }
      const iso = new Date(start.time).toISOString();
      const title = get(hevy ? "title" : "workout name") || null;
      const w: CsvWorkout = sessions.get(iso) ?? {
        start: iso,
        end: new Date(end).toISOString(),
        day: start.day,
        title,
        notes: [],
        exercises: new Map(),
      };
      if (w.title !== title || Date.parse(w.end) !== end) {
        result.invalid.push(index);
        continue;
      }
      sessions.set(iso, w);
      addNote(w.notes, get(hevy ? "description" : "workout notes"));
      const group = hevy ? get("superset_id") || null : null;
      const ex = w.exercises.get(name) ?? { name, group, notes: [], sets: [] };
      if (ex.group !== group) ex.group = null;
      w.exercises.set(name, ex);
      addNote(ex.notes, get(hevy ? "exercise_notes" : "notes"));
      if (order === "note") {
        result.ignored++;
        continue;
      }
      const type = setType(order);
      const weight = numeric(get(weightName)),
        reps = numeric(get("reps")),
        seconds = numeric(get(hevy ? "duration_seconds" : "seconds")),
        distance = numeric(get(distanceName ?? "distance"));
      const rawWeight = get("weight unit").toLowerCase();
      const rawDistance = get("distance unit").toLowerCase();
      const unit =
        rawWeight === "kg"
          ? "kg"
          : /^lbs?$/.test(rawWeight)
            ? "lb"
            : result.unit;
      const distanceUnit = /^(mi|miles?)$/.test(rawDistance)
        ? "mi"
        : rawDistance === "km"
          ? "km"
          : /^(m|meters?|metres?)$/.test(rawDistance)
            ? "m"
            : result.distanceUnit;
      if (
        (!!rawWeight && !!weight && !unit) ||
        (!!rawDistance && !!distance && !distanceUnit) ||
        !type ||
        !Number.isFinite(weight ?? 0) ||
        !Number.isSafeInteger(reps ?? 0) ||
        (reps ?? 0) < 0 ||
        !Number.isSafeInteger(seconds ?? 0) ||
        (seconds ?? 0) < 0 ||
        !Number.isFinite(distance ?? 0) ||
        (distance ?? 0) < 0 ||
        (distance ?? 0) > Number.MAX_SAFE_INTEGER / 1610 ||
        (!reps && !seconds)
      ) {
        result.invalid.push(index);
        continue;
      }
      if (get("rpe")) result.hasRpe = true;

      ex.sets.push({
        type,
        unit,
        distanceUnit,
        weight,
        reps: reps || null,
        seconds: seconds || null,
        distance: distance || null,
      });
    }
    for (const w of sessions.values()) {
      for (const [name, ex] of w.exercises)
        if (!ex.sets.length) w.exercises.delete(name);
      if (w.exercises.size) result.workouts.push(w);
    }
    return result;
  } catch {
    return null;
  }
}
