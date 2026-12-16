// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { initI18n } from "../i18n/i18n.ts";
import { MuscleMap } from "./MuscleMap.tsx";

beforeEach(async () => {
  await initI18n("en");
});

/** Fill class and opacity of the first shape drawn for `muscle`. */
function look(container: HTMLElement, muscle: string) {
  const el = container.querySelector(`[data-muscle="${muscle}"]`);
  if (el === null) throw new Error(`no shape for ${muscle}`);
  return {
    cls: el.getAttribute("class") ?? "",
    opacity: el.getAttribute("fill-opacity"),
  };
}

describe("MuscleMap", () => {
  it("lights primary strongly, secondary faintly, the rest grey", () => {
    const { container } = render(
      <MuscleMap primary={["chest"]} secondary={["front_delts", "triceps"]} />,
    );
    expect(look(container, "chest")).toEqual({
      cls: "fill-accent",
      opacity: "1",
    });
    expect(look(container, "triceps")).toEqual({
      cls: "fill-accent",
      opacity: "0.45",
    });
    expect(look(container, "quads")).toEqual({
      cls: "fill-muscle",
      opacity: "1",
    });
    // Both views draw the triceps.
    expect(
      container.querySelectorAll('[data-muscle="triceps"]').length,
    ).toBeGreaterThan(2);
  });

  it("a muscle in both lists is primary", () => {
    const { container } = render(
      <MuscleMap primary={["chest"]} secondary={["chest"]} />,
    );
    expect(look(container, "chest").opacity).toBe("1");
  });

  it("selected lights a muscle", () => {
    const { container } = render(
      <MuscleMap primary={[]} secondary={[]} selected="lats" />,
    );
    expect(look(container, "lats")).toEqual({
      cls: "fill-accent",
      opacity: "1",
    });
  });

  it("reads as one sentence", async () => {
    const { rerender } = render(
      <MuscleMap primary={["chest"]} secondary={["front_delts", "triceps"]} />,
    );
    expect(
      screen.getByRole("img", {
        name: "Works chest; also front delts, triceps",
      }),
    ).toBeTruthy();
    rerender(<MuscleMap primary={["chest"]} secondary={[]} />);
    expect(screen.getByRole("img", { name: "Works chest" })).toBeTruthy();
    await initI18n("it");
    rerender(<MuscleMap primary={["chest"]} secondary={["triceps"]} />);
    expect(
      screen.getByRole("img", { name: "Allena petto; anche tricipiti" }),
    ).toBeTruthy();
  });
});
