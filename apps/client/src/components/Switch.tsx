/** An on/off row: the label, then a track; role="switch". */
export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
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
      className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left"
    >
      <span className="flex-1">{label}</span>
      <span
        aria-hidden="true"
        className={`flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 ${
          checked ? "justify-end bg-accent" : "justify-start bg-border"
        }`}
      >
        <span className="h-5 w-5 rounded-full bg-bg" />
      </span>
    </button>
  );
}
