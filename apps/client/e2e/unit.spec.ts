import { expect, test } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  BENCH,
  card,
  firstSet,
  logFirstSet,
  startWith,
  surface,
} from "./helpers.ts";

test("a card switched to lb converts and the next workout keeps lb", async ({
  page,
}) => {
  await startWith(page, [BENCH]);
  await logFirstSet(page, BENCH, "22.5", "5");
  await card(page, BENCH)
    .getByRole("button", { name: `Options for ${BENCH}` })
    .click();
  await page.getByRole("menuitemradio", { name: en.log.unitLb }).click();
  await expect(
    firstSet(page, BENCH).getByRole("button", { name: /^Weight,/ }),
  ).toHaveAccessibleName("Weight, 50 lb");
  await expect(page.getByText("Weights now in lb")).toBeVisible();

  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  await expect(
    page.getByRole("region", { name: en.history.summary.title }),
  ).toBeVisible();

  await startWith(page, [BENCH]);
  await expect(
    firstSet(page, BENCH).getByRole("button", { name: /^Weight,/ }),
  ).toHaveAccessibleName("Weight, 50 lb");
});
