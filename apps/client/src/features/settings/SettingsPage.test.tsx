// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSetting, setSetting } from "../../db/settings.ts";
import { listRows } from "../../db/repository.ts";
import { addExercise, addWorkout, testContext } from "../../db/test/helpers.ts";
import { addExercises } from "../workout/actions.ts";
import en from "../../i18n/en.json";
import it_ from "../../i18n/it.json";
import { initI18n } from "../../i18n/i18n.ts";
import { renderApp } from "../../test/renderApp.tsx";
import { stubViewport } from "../../test/viewport.ts";

beforeEach(async () => {
  await initI18n("en");
  document.documentElement.className = "dark";
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SettingsPage", () => {
  it("choosing Italiano saves the language and switches the UI", async () => {
    const { ctx } = await renderApp("/settings");
    await userEvent.click(
      await screen.findByRole("radio", { name: "Italiano" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: it_.nav.history }),
      ).toBeInTheDocument();
    });
    expect(await getSetting(ctx, "language")).toBe("it");
  });

  it("choosing Light saves the theme and applies it", async () => {
    const { ctx } = await renderApp("/settings");
    await userEvent.click(
      await screen.findByRole("radio", { name: en.settings.themes.light }),
    );
    await waitFor(() => {
      expect(document.documentElement.classList.contains("light")).toBe(true);
    });
    expect(await getSetting(ctx, "theme")).toBe("light");
  });

  it("System follows the device preference", async () => {
    const ctx = await testContext();
    await setSetting(ctx, "theme", "system");
    await renderApp("/settings", { ctx });
    stubViewport(390, { dark: false });
    await userEvent.click(
      await screen.findByRole("radio", { name: en.settings.themes.dark }),
    );
    await userEvent.click(
      screen.getByRole("radio", { name: en.settings.themes.system }),
    );
    await waitFor(() => {
      expect(document.documentElement.classList.contains("light")).toBe(true);
    });
  });

  it("radios reflect the stored values", async () => {
    const ctx = await testContext();
    await setSetting(ctx, "theme", "light");
    await setSetting(ctx, "language", "en");
    await renderApp("/settings", { ctx });
    expect(
      await screen.findByRole("radio", { name: en.settings.themes.light }),
    ).toBeChecked();
    expect(screen.getByRole("radio", { name: "English" })).toBeChecked();
    expect(
      screen.getByRole("radio", { name: en.settings.themes.dark }),
    ).not.toBeChecked();
  });

  it("defaults: dark theme checked when nothing is stored", async () => {
    await renderApp("/settings");
    expect(
      await screen.findByRole("radio", { name: en.settings.themes.dark }),
    ).toBeChecked();
  });

  it("units default to kg; choosing lb saves it and new empty sets use lb", async () => {
    const ctx = await testContext();
    await renderApp("/settings", { ctx });
    const kg = await screen.findByRole("radio", { name: en.settings.units.kg });
    expect(kg).toBeChecked();
    await userEvent.click(
      screen.getByRole("radio", { name: en.settings.units.lb }),
    );
    await waitFor(async () => {
      expect(await getSetting(ctx, "weight_unit")).toBe("lb");
    });
    expect(
      screen.getByRole("radio", { name: en.settings.units.lb }),
    ).toBeChecked();
    const ex = await addExercise(ctx);
    const w = await addWorkout(ctx, { ended_at: null });
    await addExercises(ctx, w.id, [ex.id]);
    const [we] = await listRows(ctx, "workout_exercises", {
      where: { workout_id: w.id },
    });
    const [set] = await listRows(ctx, "sets", {
      where: { workout_exercise_id: we?.id ?? "" },
    });
    expect(set?.weight_unit).toBe("lb");
  });
});
