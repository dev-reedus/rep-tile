import { useState } from "react";
import { useTranslation } from "react-i18next";

/** A workout's optional title; saved when the field loses focus or on Enter. */
export function TitleField({
  initial,
  onSave,
}: {
  initial: string;
  onSave: (title: string) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial.trim());
  const save = () => {
    const next = value.trim();
    if (next === saved) return;
    setSaved(next);
    onSave(next);
  };
  return (
    <label className="flex flex-col text-sm text-muted">
      {t("history.edit.titleField")}
      <input
        value={value}
        maxLength={60}
        autoComplete="off"
        className="min-h-11 rounded-lg border border-border bg-bg px-2 text-base text-text"
        onChange={(e) => {
          setValue(e.target.value);
        }}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
        }}
      />
    </label>
  );
}
