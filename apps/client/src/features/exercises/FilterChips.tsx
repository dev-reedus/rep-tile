type Props<T extends string> = {
  label: string;
  options: readonly T[];
  labelOf: (value: T) => string;
  /** Values currently on. */
  selected: readonly T[];
  onToggle: (value: T) => void;
};

/** A labelled row of toggle chips (horizontal scroll on narrow screens). */
export function FilterChips<T extends string>(p: Props<T>) {
  return (
    <div
      role="group"
      aria-label={p.label}
      className="flex gap-2 overflow-x-auto pb-1 @3xl/page:flex-wrap"
    >
      {p.options.map((value) => {
        const on = p.selected.includes(value);
        return (
          <button
            key={value}
            type="button"
            aria-pressed={on}
            onClick={() => {
              p.onToggle(value);
            }}
            className={`min-h-11 shrink-0 rounded-full border px-4 text-sm ${
              on ? "border-accent bg-accent text-bg" : "border-border text-text"
            }`}
          >
            {p.labelOf(value)}
          </button>
        );
      })}
    </div>
  );
}
