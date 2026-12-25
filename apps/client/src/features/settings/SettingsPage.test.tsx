// @vitest-environment jsdom
import { Capacitor } from "@capacitor/core";
import * as storage from "../../platform/storage.ts";
import { ATTRIBUTION } from "@reptile/exercise-data";
import { screen, waitFor, within } from "@testing-library/react";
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

  it("Image credits opens a sheet listing the muscle map", async () => {
    await renderApp("/settings");
    await userEvent.click(
      await screen.findByRole("button", { name: en.credits.open }),
    );
    const sheet = screen.getByRole("dialog", { name: en.credits.open });
    expect(within(sheet).getByText("GV79 · License: MIT")).toBeInTheDocument();
    expect(
      within(sheet).getByRole("link", {
        name: `github.com/GV79/react-body-highlighter ${en.credits.external}`,
      }),
    ).toHaveAttribute("href", "https://github.com/GV79/react-body-highlighter");
  });

  it("Image credits carries the Gym visual notice and the dataset credit", async () => {
    await renderApp("/settings");
    await userEvent.click(
      await screen.findByRole("button", { name: en.credits.open }),
    );
    const sheet = screen.getByRole("dialog", { name: en.credits.open });
    expect(within(sheet).getByText(ATTRIBUTION)).toBeInTheDocument();
    expect(
      within(sheet).getByRole("link", {
        name: `gymvisual.com/ ${en.credits.external}`,
      }),
    ).toHaveAttribute("href", "https://gymvisual.com/");
    expect(
      within(sheet).getByText("Hasan Emir Yıldırım · License: MIT"),
    ).toBeInTheDocument();
    expect(
      within(sheet).getByRole("link", {
        name: `github.com/hasaneyldrm/exercises-dataset ${en.credits.external}`,
      }),
    ).toHaveAttribute(
      "href",
      "https://github.com/hasaneyldrm/exercises-dataset",
    );
    expect(within(sheet).queryByText(/coming soon/i)).toBeNull();
  });

  it("About opens the open-source licenses", async () => {
    await renderApp("/settings");
    await userEvent.click(
      await screen.findByRole("button", { name: en.about.licenses }),
    );
    const sheet = screen.getByRole("dialog", { name: en.about.licenses });
    expect(
      await within(sheet).findByRole("button", { name: /^RepTile / }),
    ).toBeInTheDocument();
  });

  it("About opens the privacy policy", async () => {
    await renderApp("/settings");
    await userEvent.click(
      await screen.findByRole("button", { name: en.about.privacy }),
    );
    expect(
      screen.getByRole("dialog", { name: en.about.privacy }),
    ).toBeInTheDocument();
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

function notifications(
  permission: "granted" | "denied" | "prompt" | "unsupported",
  exact: boolean,
) {
  return {
    permission: vi.fn(() => Promise.resolve(permission)),
    ensurePermission: vi.fn(() =>
      Promise.resolve<"granted" | "denied">(
        permission === "granted" ? "granted" : "denied",
      ),
    ),
    exactAllowed: vi.fn(() => Promise.resolve(exact)),
    openExactSettings: vi.fn(() => Promise.resolve()),
    schedule: vi.fn(() => Promise.resolve()),
    cancel: vi.fn(() => Promise.resolve()),
  } as const;
}

describe("Rest timer settings", () => {
  it("vibration on and sound off by default; toggling saves", async () => {
    const { ctx } = await renderApp("/settings");
    const vibration = await screen.findByRole("switch", {
      name: en.settings.rest.vibration,
    });
    const sound = screen.getByRole("switch", { name: en.settings.rest.sound });
    expect(vibration.getAttribute("aria-checked")).toBe("true");
    expect(sound.getAttribute("aria-checked")).toBe("false");
    expect(
      screen.getByRole("group", { name: en.settings.rest.title }),
    ).toContainElement(vibration);
    await userEvent.click(vibration);
    await userEvent.click(sound);
    await waitFor(async () => {
      expect(await getSetting(ctx, "rest_vibration")).toBe(false);
      expect(await getSetting(ctx, "rest_sound")).toBe(true);
    });
    await waitFor(() => {
      expect(vibration.getAttribute("aria-checked")).toBe("false");
      expect(sound.getAttribute("aria-checked")).toBe("true");
    });
  });

  it("notes when notifications are off in the system", async () => {
    await renderApp("/settings", {
      notifications: notifications("denied", true),
    });
    expect(
      await screen.findByText(en.settings.rest.notificationsOff),
    ).toBeTruthy();
    expect(screen.queryByText(en.settings.rest.exactOff)).toBeNull();
  });

  it("notes late alerts on Android and opens Alarms & reminders", async () => {
    const n = notifications("granted", false);
    await renderApp("/settings", { notifications: n });
    expect(await screen.findByText(en.settings.rest.exactOff)).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: en.rest.exact.open }),
    );
    expect(n.openExactSettings).toHaveBeenCalledTimes(1);
  });

  it("checks again when you come back from system settings", async () => {
    const n = notifications("granted", false);
    await renderApp("/settings", { notifications: n });
    await screen.findByText(en.settings.rest.exactOff);
    n.exactAllowed.mockImplementation(() => Promise.resolve(true));
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => {
      expect(screen.queryByText(en.settings.rest.exactOff)).toBeNull();
    });
  });

  it.each([
    ["web", notifications("unsupported", true)],
    ["all allowed", notifications("granted", true)],
  ])("%s: no notes", async (_, n) => {
    await renderApp("/settings", { notifications: n });
    await screen.findByRole("switch", { name: en.settings.rest.sound });
    await waitFor(() => {
      expect(n.permission).toHaveBeenCalled();
    });
    expect(screen.queryByText(en.settings.rest.notificationsOff)).toBeNull();
    expect(screen.queryByText(en.settings.rest.exactOff)).toBeNull();
  });
});

it("shows the diary and media breakdown and refreshes a low quota warning", async () => {
  const estimate = vi.fn().mockResolvedValue({ usage: 95e6, quota: 100e6 });
  const original = Object.getOwnPropertyDescriptor(navigator, "storage");
  Object.defineProperty(navigator, "storage", {
    configurable: true,
    value: { estimate },
  });
  vi.stubGlobal("caches", {
    open: () => Promise.resolve({ keys: () => Promise.resolve([]) }),
  });
  try {
    await renderApp("/settings");
    expect(await screen.findByText(en.mediaStorage.lowQuota)).toBeVisible();
    await waitFor(() => {
      expect(
        screen.getByText(en.mediaStorage.diary).nextElementSibling,
      ).toHaveTextContent(/MB/);
    });
    await waitFor(() => {
      expect(
        screen.getByText(en.mediaStorage.thumbnails).nextElementSibling,
      ).toHaveTextContent("0 MB");
    });
    expect(
      screen.getByText(en.mediaStorage.quota).nextElementSibling,
    ).toHaveTextContent("5 MB");
    estimate.mockResolvedValue({ usage: 10e6, quota: 100e6 });
    window.dispatchEvent(new Event("focus"));
    await waitFor(() => {
      expect(screen.queryByText(en.mediaStorage.lowQuota)).toBeNull();
    });
    expect(
      screen.getByText(en.mediaStorage.quota).nextElementSibling,
    ).toHaveTextContent("90 MB");
    estimate.mockRejectedValue(new Error("blocked"));
    window.dispatchEvent(new Event("focus"));
    await waitFor(() => {
      expect(screen.queryByText(en.mediaStorage.quota)).toBeNull();
    });
    expect(screen.queryByText(en.mediaStorage.lowQuota)).toBeNull();
  } finally {
    if (original) Object.defineProperty(navigator, "storage", original);
    else Reflect.deleteProperty(navigator, "storage");
  }
});

it("shows bundled media and warns about low device space on native", async () => {
  const native = vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
  const free = vi.spyOn(storage, "availableBytes").mockResolvedValue(400e6);
  try {
    await renderApp("/settings");
    expect(await screen.findByText(en.mediaStorage.lowDevice)).toBeVisible();
    expect(
      screen.getByText(en.mediaStorage.device).nextElementSibling,
    ).toHaveTextContent("400 MB");
    await waitFor(() => {
      expect(
        screen.getByText(en.mediaStorage.thumbnails).nextElementSibling,
      ).toHaveTextContent(/[1-9].*MB/);
    });
    expect(screen.getByText(/Included in the app/)).toHaveTextContent(/MB/);
  } finally {
    native.mockRestore();
    free.mockRestore();
  }
});
