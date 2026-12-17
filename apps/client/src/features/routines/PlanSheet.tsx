import type { Routine } from "@reptile/shared";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { useDbAction } from "../../db/react/hooks.ts";
import { savePlan, type PlanDetail, type PlanEntry } from "./plans.ts";

const field =
  "min-h-11 w-full min-w-0 rounded-xl border border-border bg-bg px-3";
const control = "size-11 shrink-0 rounded-lg text-accent disabled:opacity-30";
type Draft = PlanEntry & { key: number };

export function PlanSheet({
  plan,
  routines,
  onClose,
  onSaved,
}: {
  plan: PlanDetail | null;
  routines: Routine[];
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const { t } = useTranslation();
  const action = useDbAction();
  const [name, setName] = useState(plan?.name ?? "");
  const [rows, setRows] = useState<Draft[]>(
    () => plan?.routineIds.map((routineId, key) => ({ routineId, key })) ?? [],
  );
  const nextKey = useRef(rows.length);
  const title = t(plan ? "plans.edit" : "plans.new");
  const canSave =
    name.trim() !== "" &&
    rows.length > 0 &&
    rows.every((row) =>
      "routineId" in row
        ? routines.some((r) => r.id === row.routineId)
        : row.name.trim() !== "",
    );
  const add = (entry: PlanEntry) => {
    setRows([...rows, { ...entry, key: nextKey.current++ }]);
  };
  const move = (index: number, to: number) => {
    const next = rows.slice();
    const [item] = next.splice(index, 1);
    if (item) next.splice(to, 0, item);
    setRows(next);
  };
  return (
    <Popup label={title} onClose={onClose}>
      <form
        className="flex flex-col gap-3 p-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave)
            action.run(
              (ctx) => savePlan(ctx, plan?.id ?? null, name, rows),
              (saved) => {
                onSaved(saved.id);
              },
            );
        }}
      >
        <h2 className="text-lg font-semibold">{title}</h2>
        <label className="flex flex-col gap-1 text-sm text-muted">
          {t("plans.name")}
          <input
            className={field + " text-base text-text"}
            maxLength={60}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
        </label>
        <p className="text-sm text-muted">{t("plans.hint")}</p>
        <ol className="flex flex-col gap-2">
          {rows.map((row, index) => {
            const position = index + 1;
            return (
              <li
                key={row.key}
                className="flex flex-wrap items-center gap-1 rounded-xl bg-bg p-2"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent/15 text-sm font-medium text-accent">
                  {position}
                </span>
                {"routineId" in row ? (
                  <span className="min-w-0 flex-1 basis-28 wrap-anywhere font-medium">
                    {routines.find((r) => r.id === row.routineId)?.name ??
                      t("routines.notFound")}
                  </span>
                ) : (
                  <input
                    aria-label={t("plans.routineName", { position })}
                    className={field + " flex-1 basis-28"}
                    placeholder={t("routines.renameLabel")}
                    maxLength={60}
                    value={row.name}
                    onChange={(e) => {
                      setRows(
                        rows.map((item) =>
                          item === row
                            ? { ...row, name: e.target.value }
                            : item,
                        ),
                      );
                    }}
                  />
                )}
                <div className="ml-auto flex">
                  <button
                    className={control}
                    type="button"
                    aria-label={t("plans.up", { position })}
                    disabled={index === 0}
                    onClick={() => {
                      move(index, index - 1);
                    }}
                  >
                    ↑
                  </button>
                  <button
                    className={control}
                    type="button"
                    aria-label={t("plans.down", { position })}
                    disabled={index === rows.length - 1}
                    onClick={() => {
                      move(index, index + 1);
                    }}
                  >
                    ↓
                  </button>
                  <button
                    className="size-11 text-xl text-muted"
                    type="button"
                    aria-label={t("plans.remove", { position })}
                    onClick={() => {
                      setRows(rows.filter((item) => item !== row));
                    }}
                  >
                    ×
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
        {routines.length > 0 && (
          <select
            className={field}
            aria-label={t("plans.addExisting")}
            value=""
            onChange={(e) => {
              if (e.target.value) add({ routineId: e.target.value });
            }}
          >
            <option value="" disabled>
              {t("plans.addExisting")}
            </option>
            {routines.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          className="min-h-11 rounded-xl border border-dashed border-border font-medium text-accent"
          onClick={() => {
            add({ name: "" });
          }}
        >
          + {t("routines.new")}
        </button>
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          <button
            type="button"
            className="min-h-11 flex-1 rounded-xl px-3"
            onClick={onClose}
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            className="min-h-11 flex-1 rounded-xl bg-accent px-3 font-semibold text-bg disabled:opacity-50"
            disabled={!canSave || action.pending}
          >
            {t("common.save")}
          </button>
        </div>
      </form>
    </Popup>
  );
}
