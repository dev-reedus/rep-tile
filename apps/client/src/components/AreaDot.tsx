import type { BodyArea } from "@reptile/shared";

/** A body area's colour. Decorative: put the area's name next to it or in a label. */
export function AreaDot({ area }: { area: BodyArea }) {
  return (
    <span
      aria-hidden="true"
      data-area={area}
      className="area-dot size-[7px] shrink-0 rounded-full"
    />
  );
}
