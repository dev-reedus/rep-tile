// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { SETTING_IDS, setSetting } from "../../db/settings.ts";
import { testContext } from "../../db/test/helpers.ts";
import {
  getRestFeedback,
  loadRecent,
  loadRest,
  saveRecent,
  saveRest,
} from "./restStore.ts";
import { startRest } from "./restTimer.ts";

const rest = startRest(
  { workoutId: "w1", setId: "s1", exerciseName: "Bench", durationSec: 90 },
  new Date("2026-01-01T10:00:00.000Z"),
);

beforeEach(() => {
  localStorage.clear();
});

describe("rest state", () => {
  it("round-trips", () => {
    saveRest(localStorage, rest);
    expect(loadRest(localStorage)).toEqual(rest);
  });

  it("null removes it", () => {
    saveRest(localStorage, rest);
    saveRest(localStorage, null);
    expect(localStorage.getItem("reptile.rest")).toBeNull();
    expect(loadRest(localStorage)).toBeNull();
  });

  it.each(["{", '{"setId":1}', "null", "[]"])(
    "a broken value %s reads as none and is removed",
    (raw) => {
      localStorage.setItem("reptile.rest", raw);
      expect(loadRest(localStorage)).toBeNull();
      expect(localStorage.getItem("reptile.rest")).toBeNull();
    },
  );
});

describe("recent rests", () => {
  it("round-trips", () => {
    saveRecent(localStorage, [120, 90]);
    expect(loadRecent(localStorage)).toEqual([120, 90]);
  });

  it.each(["{", '"x"', '[1,"a"]', "[-5]"])("a broken value %s is []", (raw) => {
    localStorage.setItem("reptile.restRecent", raw);
    expect(loadRecent(localStorage)).toEqual([]);
  });
});

describe("rest feedback settings", () => {
  it("defaults: vibration on, sound off", async () => {
    const ctx = await testContext();
    expect(await getRestFeedback(ctx)).toEqual({
      vibration: true,
      sound: false,
    });
  });

  it("reads the stored switches", async () => {
    const ctx = await testContext();
    await setSetting(ctx, "rest_sound", true);
    await setSetting(ctx, "rest_vibration", false);
    expect(await getRestFeedback(ctx)).toEqual({
      vibration: false,
      sound: true,
    });
  });

  it("the new keys have their own fixed ids", () => {
    expect(SETTING_IDS.rest_vibration).toBe(
      "01a277b5-1293-752f-bd46-63f079959f65",
    );
    expect(SETTING_IDS.rest_sound).toBe("01a277b5-1293-752f-bd46-63f079959f66");
    const ids = Object.values(SETTING_IDS);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
