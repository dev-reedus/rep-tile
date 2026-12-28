// @vitest-environment jsdom
import { CATALOG, isWeakDemo } from "@reptile/exercise-data";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import en from "../i18n/en.json";
import { initI18n } from "../i18n/i18n.ts";
import {
  ExerciseAnimation,
  ExerciseThumb,
  mediaUrl,
} from "./ExerciseMedia.tsx";

const lib = CATALOG.find((e) => e.media && !e.media.variantOf);
if (lib === undefined) throw new Error("empty catalog");
const media = lib.media;
if (!media) throw Error("Missing media");
const row = {
  id: lib.id,
  primary_muscles: lib.primary,
  secondary_muscles: lib.secondary,
};
const custom = {
  id: "0190f0c0-0000-7000-8000-000000000001",
  primary_muscles: ["biceps" as const],
  secondary_muscles: [],
};

let reduced = false;
let motionChanged: (() => void) | undefined;
let observe: ((entries: { isIntersecting: boolean }[]) => void) | undefined;
const play = vi.fn(() => Promise.resolve());
const pause = vi.fn();

beforeAll(async () => {
  await initI18n("en");
});
beforeEach(() => {
  reduced = false;
  observe = undefined;
  play.mockClear();
  pause.mockClear();
  vi.stubGlobal(
    "matchMedia",
    (q: string) =>
      ({
        matches: q.includes("reduce") && reduced,
        addEventListener: (_: string, fn: () => void) => {
          if (q.includes("reduce")) motionChanged = fn;
        },
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList,
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
        observe = cb;
      }
      observe() {}
      disconnect() {}
    },
  );
  Object.defineProperty(HTMLMediaElement.prototype, "play", {
    configurable: true,
    value: play,
  });
  Object.defineProperty(HTMLMediaElement.prototype, "pause", {
    configurable: true,
    value: pause,
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("mediaUrl", () => {
  it("points at the bundled exercises folder", () => {
    expect(mediaUrl("a.webp")).toBe("/media/exercises/a.webp");
  });
});

describe("ExerciseThumb", () => {
  it("shows the still, lazily, as decoration", () => {
    const { container } = render(<ExerciseThumb exercise={row} />);
    const img = container.querySelector("img");
    expect(img).toHaveAttribute("src", `/media/exercises/${media.still}`);
    expect(img).toHaveAttribute("loading", "lazy");
    expect(img).toHaveAttribute("decoding", "async");
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("width", "40");
    expect(img).toHaveAttribute("height", "40");
  });

  it("falls back to the muscle map when the still fails", () => {
    const { container } = render(<ExerciseThumb exercise={row} />);
    fireEvent.error(container.querySelector("img") as HTMLImageElement);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("shows the muscle map for a custom exercise", () => {
    const { container } = render(<ExerciseThumb exercise={custom} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });
});

describe("ExerciseAnimation", () => {
  const setup = () => render(<ExerciseAnimation exercise={row} name="Curl" />);
  const video = () =>
    screen.getByLabelText<HTMLVideoElement>("Curl demonstration");

  it("loops a muted inline video over the still", () => {
    setup();
    const v = video();
    expect(v.tagName).toBe("VIDEO");
    expect(v.muted).toBe(true);
    expect(v.loop).toBe(true);
    expect(v).toHaveAttribute("playsinline");
    expect(v).toHaveAttribute("poster", `/media/exercises/${media.still}`);
    expect(v).toHaveAttribute("src", `/media/exercises/${media.video}`);
    expect(v.autoplay).toBe(true);
  });

  it("the toggle pauses and plays, and its label follows", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: en.media.pause }));
    expect(pause).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: en.media.play }));
    expect(play).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: en.media.pause })).toBeTruthy();
  });

  it("with reduced motion waits for Play", async () => {
    reduced = true;
    const user = userEvent.setup();
    setup();
    expect(video().autoplay).toBe(false);
    await user.click(screen.getByRole("button", { name: en.media.play }));
    expect(play).toHaveBeenCalled();
  });

  it("pauses when reduced motion is switched on while it plays", () => {
    setup();
    expect(screen.getByRole("button", { name: en.media.pause })).toBeTruthy();
    reduced = true;
    act(() => {
      motionChanged?.();
    });
    expect(pause).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: en.media.play })).toBeTruthy();
  });

  it("pauses off screen and when the app is hidden", () => {
    setup();
    act(() => {
      observe?.([{ isIntersecting: false }]);
    });
    expect(pause).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(pause).toHaveBeenCalledTimes(2);
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
  });

  it("shows the still when the video fails", () => {
    const { container } = setup();
    fireEvent.error(video());
    expect(container.querySelector("video")).toBeNull();
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      `/media/exercises/${media.still}`,
    );
  });

  it("renders nothing for a custom exercise", () => {
    const { container } = render(
      <ExerciseAnimation exercise={custom} name="Mine" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("names the variation a stand-in clip shows, also when only the still loads", () => {
    const close = CATALOG.find((e) => e.media?.variantOf);
    const shown = close?.media?.variantOf?.en;
    if (!close || shown === undefined) throw Error("no variation");
    const { container } = render(
      <ExerciseAnimation
        exercise={{
          id: close.id,
          primary_muscles: close.primary,
          secondary_muscles: close.secondary,
        }}
        name={close.names.en}
      />,
    );
    const note = en.media.variation.replace("{{name}}", shown);
    const label = en.media.demo.replace("{{name}}", shown);
    expect(screen.getByText(note)).toBeTruthy();
    expect(screen.getByLabelText(label)).toBeTruthy();
    const video = container.querySelector("video");
    if (!video) throw Error("no video");
    fireEvent.error(video);
    expect(screen.getByRole("img", { name: label })).toBeTruthy();
    expect(screen.getByText(note)).toBeTruthy();
  });
});

it("requires an explicit choice for weak matches and resets it on change", async () => {
  const weak = CATALOG.filter((e) => isWeakDemo(e.id));
  expect(weak.every((e) => e.media?.variantOf)).toBe(true);
  const [one, two] = weak;
  if (!one || !two) throw Error("missing weak variants");
  const demo = (id: string) => (
    <>
      <ExerciseThumb exercise={{ ...row, id }} />
      <ExerciseAnimation exercise={{ ...row, id }} name="test" />
    </>
  );
  const { container, rerender } = render(demo(one.id));
  expect(container.querySelector("video,img")).toBeNull();
  await userEvent.click(
    screen.getByRole("button", { name: /Show related exercise/ }),
  );
  expect(container.querySelector("video")).not.toBeNull();
  rerender(demo(two.id));
  expect(container.querySelector("video")).toBeNull();
});
