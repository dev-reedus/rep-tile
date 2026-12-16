import type { Muscle } from "@reptile/shared";
import type { TFunction } from "i18next";
import type { MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { CUT_LINES, SHAPES, type View } from "./muscleMap/shapes.ts";

// One viewBox for both figures: front at x 0, back at x 110, labels below.
const WIDTH = 210;
const HEIGHT = 212;
const OFFSET: Record<View, number> = { front: 0, back: 110 };
const TOP = 2;

const names = (t: TFunction, list: readonly Muscle[], lang: string) =>
  list.map((m) => t(`muscles.${m}`).toLocaleLowerCase(lang)).join(", ");

/** One sentence for screen readers: "Works chest; also front delts, triceps". */
export function muscleMapLabel(
  t: TFunction,
  lang: string,
  primary: readonly Muscle[],
  secondary: readonly Muscle[],
  empty?: string,
): string {
  const also = secondary.filter((m) => !primary.includes(m));
  if (primary.length === 0 && also.length === 0)
    return empty ?? t("muscleMap.none");
  if (primary.length === 0)
    return t("muscleMap.lightly", { secondary: names(t, also, lang) });
  if (also.length === 0)
    return t("muscleMap.works", { primary: names(t, primary, lang) });
  return t("muscleMap.worksAlso", {
    primary: names(t, primary, lang),
    secondary: names(t, also, lang),
  });
}

type Props = {
  primary: readonly Muscle[];
  secondary: readonly Muscle[];
  /** Lit as primary (the Body sheet's choice). */
  selected?: Muscle | null;
  /** The colour behind the map, for the lines where shapes were split. */
  on?: "surface" | "bg";
  /** Label when nothing is lit. */
  emptyLabel?: string;
  className?: string;
  /** A tap, in shape units of the view it landed on (the Body sheet). */
  onPointer?: (view: View, x: number, y: number) => void;
};

/**
 * Front and back body: primary muscles bright, secondary faint, the rest
 * grey. Pure SVG; one label for screen readers, the shapes are hidden.
 */
export function MuscleMap(p: Props) {
  const { t, i18n } = useTranslation();
  const lit = (m: Muscle | null) =>
    m === null
      ? "idle"
      : m === p.selected || p.primary.includes(m)
        ? "primary"
        : p.secondary.includes(m)
          ? "secondary"
          : "idle";

  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    if (p.onPointer === undefined) return;
    const rect = e.currentTarget.getBoundingClientRect();
    // The drawing is fitted and centred in the box (preserveAspectRatio meet).
    const scale = Math.min(rect.width / WIDTH, rect.height / HEIGHT);
    if (!(scale > 0)) return;
    const left = rect.left + (rect.width - WIDTH * scale) / 2;
    const top = rect.top + (rect.height - HEIGHT * scale) / 2;
    const x = (e.clientX - left) / scale;
    const y = (e.clientY - top) / scale - TOP;
    const view: View =
      x < (OFFSET.back + 100 + OFFSET.front) / 2 ? "front" : "back";
    p.onPointer(view, x - OFFSET[view], y);
  };

  const gap = p.on === "bg" ? "stroke-bg" : "stroke-surface";
  return (
    <svg
      role="img"
      aria-label={muscleMapLabel(
        t,
        i18n.language,
        p.primary,
        p.secondary,
        p.emptyLabel,
      )}
      viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
      className={p.className}
      onClick={p.onPointer === undefined ? undefined : onClick}
    >
      {(["front", "back"] as const).map((view) => (
        <g
          key={view}
          aria-hidden="true"
          transform={`translate(${String(OFFSET[view])},${String(TOP)})`}
        >
          {SHAPES[view].map((s, i) => {
            const state = lit(s.muscle);
            return (
              <polygon
                key={i}
                data-muscle={s.muscle ?? undefined}
                points={s.points.map((pt) => pt.join(",")).join(" ")}
                className={state === "idle" ? "fill-muscle" : "fill-accent"}
                fill-opacity={state === "secondary" ? "0.45" : "1"}
              />
            );
          })}
          {CUT_LINES[view].map(([a, b], i) => (
            <line
              key={`cut-${String(i)}`}
              x1={a[0]}
              y1={a[1]}
              x2={b[0]}
              y2={b[1]}
              className={gap}
              strokeWidth={1.3}
            />
          ))}
          <text
            x={50}
            y={HEIGHT - 6}
            textAnchor="middle"
            className="fill-muted text-[6px] tracking-wide uppercase"
          >
            {t(`muscleMap.${view}`)}
          </text>
        </g>
      ))}
    </svg>
  );
}
