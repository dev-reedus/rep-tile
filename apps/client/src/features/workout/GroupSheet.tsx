import { groupLabels, type GroupLabel, type Exercise } from "@reptile/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { isLanguage } from "../../i18n/language.ts";
import { exerciseDisplayName } from "../exercises/names.ts";

export function GroupBadge({ label }: { label: GroupLabel | undefined }) {
  const { t } = useTranslation();
  if (!label) return null;
  return (
    <span className="inline-block rounded-lg bg-tonal px-2 py-1 text-sm font-bold text-on-tonal">
      {t(label.size === 2 ? "groups.pair" : "groups.circuit")} · {label.code}
    </span>
  );
}

export function GroupSheet({
  items,
  anchor,
  save,
  close,
}: {
  items: readonly {
    row: { id: string; group_id: string | null };
    exercise: Exercise;
  }[];
  anchor: string;
  save: (ids: string[]) => void;
  close: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const labels = groupLabels(items.map((i) => i.row));
  const group = labels.has(anchor)
    ? items.find((i) => i.row.id === anchor)?.row.group_id
    : null;
  const [selected, setSelected] = useState(() =>
    items
      .filter(
        ({ row }) => row.id === anchor || (group && row.group_id === group),
      )
      .map((i) => i.row.id),
  );
  const title = t(group ? "groups.edit" : "groups.create");
  return (
    <Popup size="form" label={title} onClose={close}>
      <div className="flex flex-col gap-3 p-4 [overflow-wrap:anywhere]">
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="text-sm text-muted">{t("groups.help")}</p>
        <div className="flex flex-col gap-1">
          {items.map(({ row, exercise }) => {
            const busy = labels.has(row.id) && row.group_id !== group;
            return (
              <label
                key={row.id}
                className="flex min-h-12 cursor-pointer flex-wrap items-center gap-2 rounded-xl bg-bg p-2 has-[:disabled]:opacity-60"
              >
                <input
                  type="checkbox"
                  className="size-5 accent-accent"
                  disabled={busy || (!group && row.id === anchor)}
                  checked={selected.includes(row.id)}
                  onChange={() => {
                    setSelected((prev) =>
                      prev.includes(row.id)
                        ? prev.filter((id) => id !== row.id)
                        : [...prev, row.id],
                    );
                  }}
                />
                <span className="min-w-0 flex-1">
                  {exerciseDisplayName(exercise, lang)}
                </span>
                <GroupBadge label={labels.get(row.id)} />
              </label>
            );
          })}
        </div>
        <button
          type="button"
          className="action action-primary disabled:opacity-50"
          disabled={selected.length < 2}
          onClick={() => {
            save(selected);
          }}
        >
          {t("common.save")}
        </button>
        {group && (
          <button
            type="button"
            className="action action-tonal"
            onClick={() => {
              save([]);
            }}
          >
            {t("groups.ungroup")}
          </button>
        )}
        <button type="button" className="action action-tonal" onClick={close}>
          {t("common.cancel")}
        </button>
      </div>
    </Popup>
  );
}
