// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it } from "vitest";
import type { DbContext } from "../../db/context.ts";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import { SetRow, type Queue } from "./SetRow.tsx";

beforeAll(async () => {
  await initI18n("en");
});

describe("SetRow", () => {
  it("a unit switch underneath a typed weight shows the stored value", async () => {
    const ctx: DbContext = await testContext();
    const e = await addExercise(ctx);
    const w = await addWorkout(ctx, { ended_at: null });
    const we = await addWorkoutExercise(ctx, w.id, e.id);
    const set = await addSet(ctx, we.id, {
      weight_value: 20,
      weight_unit: "kg",
      completed_at: null,
    });
    const queue: Queue = (fn) => {
      void fn(ctx);
    };
    const row = (s: typeof set) => (
      <SetRow
        set={s}
        label="1"
        kind="weighted"
        queue={queue}
        onDelete={() => undefined}
      />
    );
    const { rerender } = render(row(set));
    const group = screen.getByRole("group", { name: /^Set / });
    await userEvent.click(
      within(group).getByRole("button", { name: /^Weight,/ }),
    );
    const field = within(group).getByRole("textbox", { name: en.log.weight });
    await userEvent.type(field, "{Control>}a{/Control}30{Enter}");
    // The 30 kg write never reaches this row: the next thing it sees is the
    // card switched to lb.
    rerender(row({ ...set, weight_value: 66, weight_unit: "lb" }));
    await waitFor(() => {
      expect(
        within(group).getByRole("button", { name: /^Weight,/ }),
      ).toHaveAccessibleName("Weight, 66 lb");
    });
  });
});
