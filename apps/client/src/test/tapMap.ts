import { fireEvent, screen } from "@testing-library/react";
import en from "../i18n/en.json";

/** Taps the sheet's map at a point in shape units of `view`. */
export function tapMap(view: "front" | "back", x: number, y: number) {
  const sheet = screen.getByRole("dialog", { name: en.body.title });
  const svg = sheet.querySelector("svg");
  if (svg === null) throw new Error("no map");
  // 1 px = 1 unit of the 210 × 200 viewBox; figures start 2 units down.
  svg.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 210, height: 200 }) as DOMRect;
  fireEvent.click(svg, {
    clientX: x + (view === "back" ? 110 : 0),
    clientY: y + 2,
  });
}
