import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

/** A routine-name field with Cancel / Save; Save needs a non-blank name. */
export function NameForm({
  initial,
  busy = false,
  onCancel,
  onSave,
}: {
  initial: string;
  busy?: boolean;
  onCancel: () => void;
  onSave: (name: string) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  const id = useId();
  const blank = name.trim() === "";
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!blank) onSave(name);
      }}
    >
      <label htmlFor={id} className="text-sm text-muted">
        {t("routines.renameLabel")}
      </label>
      <input
        id={id}
        value={name}
        maxLength={60}
        onChange={(e) => {
          setName(e.target.value);
        }}
        className="min-h-11 rounded-xl border border-border bg-bg px-3"
      />
      <div className="flex gap-2">
        <button
          type="button"
          className="min-h-11 flex-1 rounded-xl px-4"
          onClick={onCancel}
        >
          {t("common.cancel")}
        </button>
        <button
          type="submit"
          disabled={blank || busy}
          className="action action-primary flex-1 disabled:opacity-50"
        >
          {t("common.save")}
        </button>
      </div>
    </form>
  );
}
