import { fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import en from "../i18n/en.json";

/**
 * Taps an exercise in the open picker after searching for it, as a person
 * would. Tests see every row (setup.ts), and looking a name up among the
 * hundreds of unfiltered rows is slow enough to time out on CI runners.
 */
export async function pickExercise(picker: HTMLElement, name: string) {
  fireEvent.change(
    within(picker).getByRole("searchbox", { name: en.picker.search }),
    { target: { value: name } },
  );
  await userEvent.click(await within(picker).findByRole("button", { name }));
}
