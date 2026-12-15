import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

/**
 * A small bottom sheet over a dimmed backdrop for menus and pickers.
 * Tapping the backdrop or pressing Escape closes it; focus starts on the
 * first enabled control inside.
 */
export function Popup({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
  }, []);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      onKeyDown={onKeyDown}
    >
      <div
        className="absolute inset-0 bg-black/50"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        ref={ref}
        className="relative w-full max-w-sm rounded-t-2xl bg-surface p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:rounded-2xl"
      >
        {children}
      </div>
    </div>
  );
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
    <Popup onClose={onClose}>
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
