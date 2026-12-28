import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

/** Opens one of the app's dropdowns and picks the option with that text. */
export async function chooseOption(select: HTMLElement, name: string) {
  await userEvent.click(select);
  await userEvent.click(screen.getByRole("option", { name }));
}
