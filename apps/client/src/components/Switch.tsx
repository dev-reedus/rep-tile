/** An on/off row: the label, then a track; role="switch". */
export function Switch({
  label,
  checked,
  onChange,
  className = "setting-row w-full",
}: {
  label: string;
  className?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => {
        onChange(!checked);
      }}
      className={`${className} flex min-h-12 items-center gap-3 px-3 text-left`}
    >
      <span className="flex-1">{label}</span>
      <span
        aria-hidden="true"
        className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 ${
          checked ? "bg-accent" : "bg-border"
        }`}
      >
        <span
          className={`switch-thumb size-5 rounded-full ${checked ? "translate-x-5 bg-on-accent" : "scale-75 bg-muted"}`}
        />
      </span>
    </button>
  );
}
