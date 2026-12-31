import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useBackHandler } from "../platform/backHandlers.ts";

const FOCUSABLE =
  "button:not(:disabled), [href], input, select, textarea, summary";

// Phones use the full sheet width. Larger screens leave room for the backdrop
// and cap line lengths according to the content.
const widths = {
  compact: "sm:max-w-md lg:max-w-lg",
  form: "sm:max-w-xl lg:max-w-2xl",
  document: "sm:max-w-2xl lg:max-w-3xl",
  wide: "sm:max-w-2xl md:max-w-5xl xl:max-w-6xl",
};

/**
 * A modal bottom sheet that centers on larger screens. Tapping the backdrop or
 * pressing Escape closes it. Focus starts on the control marked
 * data-autofocus, else the first enabled one,
 * stays inside while open (Tab wraps), and goes back to whatever had it
 * before, if that is still on the page.
 */
export function Popup({
  label,
  onClose,
  size = "compact",
  onKeyDown: onKeyDownExtra,
  children,
}: {
  label: string;
  onClose: () => void;
  size?: keyof typeof widths;
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  useBackHandler(onClose);
  useEffect(() => {
    const opener = document.activeElement;
    // A sheet can name its main action with data-autofocus.
    (
      ref.current?.querySelector<HTMLElement>("[data-autofocus]") ??
      ref.current?.querySelector<HTMLElement>(FOCUSABLE)
    )?.focus();
    const sheet = ref.current;
    return () => {
      // Give focus back unless the chosen action already moved it elsewhere.
      const active = document.activeElement;
      const lost =
        active === null ||
        active === document.body ||
        sheet?.contains(active) === true;
      if (lost && opener instanceof HTMLElement && opener.isConnected)
        opener.focus();
    };
  }, []);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === "Tab") {
      const items = [
        ...(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []),
      ];
      const first = items[0];
      const last = items[items.length - 1];
      if (first === undefined || last === undefined) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    onKeyDownExtra?.(e);
  };
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      onKeyDown={onKeyDown}
    >
      <div
        className="sheet-backdrop absolute inset-0 bg-black/50"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`sheet-enter relative max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-[var(--rt-sheet-radius)] bg-surface p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] wrap-anywhere sm:w-[calc(100%-3rem)] sm:rounded-[var(--rt-sheet-radius)] sm:p-4 lg:p-5 ${widths[size]}`}
      >
        <div
          aria-hidden="true"
          data-sheet-handle
          className="mx-auto grid h-7 w-28 touch-none cursor-grab place-items-center sm:hidden"
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = event.clientY;
          }}
          onPointerMove={(event) => {
            if (event.isPrimary && drag.current !== null && ref.current) {
              ref.current.style.translate = `0 ${String(Math.max(0, event.clientY - drag.current))}px`;
            }
          }}
          onPointerUp={(event) => {
            if (
              event.isPrimary &&
              drag.current !== null &&
              event.clientY - drag.current >= 64
            )
              onClose();
          }}
          onLostPointerCapture={() => {
            drag.current = null;
            ref.current?.style.removeProperty("translate");
          }}
        >
          <span className="h-1 w-9 rounded-full bg-muted/60" />
        </div>
        {children}
      </div>
    </div>
  );
}

/** Up/Down (wrapping), Home and End between the enabled items of a list. */
function moveFocus(e: KeyboardEvent<HTMLDivElement>, selector: string): void {
  const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
  if (!keys.includes(e.key)) return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>(selector)];
  if (items.length === 0) return;
  e.preventDefault();
  const i = items.indexOf(document.activeElement as HTMLElement);
  const next =
    e.key === "Home"
      ? 0
      : e.key === "End"
        ? items.length - 1
        : (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
  items[next]?.focus();
}

export type MenuEntry =
  | {
      kind: "item";
      label: string;
      onSelect: () => void;
      danger?: boolean;
      disabled?: boolean;
    }
  | { kind: "radio"; label: string; checked: boolean; onSelect: () => void };

/** An action menu in a Popup. Selecting an entry closes it first. */
export function Menu({
  label,
  entries,
  onClose,
}: {
  label: string;
  entries: readonly MenuEntry[];
  onClose: () => void;
}) {
  return (
    <Popup
      label={label}
      onClose={onClose}
      onKeyDown={(e) => {
        moveFocus(e, '[role^="menuitem"]:not(:disabled)');
      }}
    >
      <div role="menu" aria-label={label} className="flex flex-col">
        {entries.map((e) => (
          <button
            key={e.label}
            type="button"
            role={e.kind === "radio" ? "menuitemradio" : "menuitem"}
            aria-checked={e.kind === "radio" ? e.checked : undefined}
            disabled={e.kind === "item" ? e.disabled : undefined}
            onClick={() => {
              onClose();
              e.onSelect();
            }}
            className={`flex min-h-11 items-center gap-3 rounded-xl px-4 text-left disabled:opacity-40 ${
              e.kind === "item" && e.danger === true ? "text-danger" : ""
            }`}
          >
            {e.kind === "radio" && (
              <span className="w-4 text-accent" aria-hidden="true">
                {e.checked ? "●" : ""}
              </span>
            )}
            {e.label}
          </button>
        ))}
      </div>
    </Popup>
  );
}
