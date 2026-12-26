import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Session } from "./session.ts";

type Keys = Awaited<ReturnType<Session["passkeys"]>>;
type Edit =
  { action: "add" } | { action: "rename" | "remove"; key: Keys[number] };

export function PasskeyManager({
  session,
  owner,
  initial,
  clearError,
  back,
  run,
  busy,
}: {
  session: Session;
  owner: string;
  initial: Keys;
  clearError: () => void;
  back: () => void;
  run: (task: () => Promise<void>) => Promise<void>;
  busy: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [keys, setKeys] = useState(initial);
  const [edit, setEdit] = useState<Edit | null>(null);
  const field =
    "mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base";
  const action = "action action-tonal";
  const [message, setMessage] = useState("");
  function select(next: Edit | null) {
    clearError();
    setMessage("");
    setEdit(next);
  }
  async function save(change: Edit, data: FormData) {
    const name = data.get("label");
    const secret = data.get("password");
    const label = typeof name === "string" ? name.trim() : "";
    const password = typeof secret === "string" ? secret : "";
    if (change.action === "add")
      await session.addPasskey(owner, label, password);
    else if (change.action === "rename")
      await session.renamePasskey(owner, change.key.id, label);
    else await session.removePasskey(owner, change.key.id, password);
    setEdit(null);
    setMessage(t("passkeys." + change.action + "Done"));
    setKeys(await session.passkeys(owner));
  }
  if (edit)
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void run(() => save(edit, data));
        }}
      >
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-3">
          <h3 className="font-semibold">{t("passkeys." + edit.action)}</h3>
          {edit.action === "remove" ? (
            <p>{t("passkeys.removeHelp", { label: edit.key.label })}</p>
          ) : (
            <label>
              {t("passkeys.label")}
              <input
                className={field}
                name="label"
                required
                pattern=".*\S.*"
                maxLength={64}
                autoComplete="off"
                defaultValue={edit.action === "rename" ? edit.key.label : ""}
                placeholder={t("passkeys.example")}
              />
            </label>
          )}
          {edit.action !== "rename" && (
            <label>
              {t("auth.password")}
              <input
                className={field}
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={256}
              />
            </label>
          )}
          <button
            type="submit"
            className={
              edit.action === "remove"
                ? "action bg-danger text-bg"
                : "action action-primary"
            }
          >
            {t(
              edit.action === "add"
                ? "passkeys.create"
                : edit.action === "remove"
                  ? "passkeys.confirm"
                  : "common.save",
            )}
          </button>
          <button
            type="button"
            className={action}
            onClick={() => {
              select(null);
            }}
          >
            {t("common.cancel")}
          </button>
        </fieldset>
      </form>
    );
  return (
    <>
      <p className="text-sm text-muted">{t("passkeys.help")}</p>
      {message && (
        <p role="status" className="text-accent">
          {message}
        </p>
      )}
      {keys.length === 0 && <p>{t("passkeys.empty")}</p>}
      {keys.map((key) => (
        <article
          key={key.id}
          aria-label={key.label}
          className="rounded-xl border border-border p-3"
        >
          <h3 className="font-semibold">{key.label}</h3>
          <p className="text-sm text-muted">
            {new Date(key.createdAt).toLocaleDateString(i18n.language, {
              dateStyle: "medium",
            })}
          </p>
          <div className="flex flex-wrap justify-between gap-2">
            <button
              type="button"
              disabled={busy}
              className="min-h-11 text-accent"
              onClick={() => {
                select({ action: "rename", key });
              }}
            >
              {t("passkeys.rename")}
            </button>
            <button
              type="button"
              disabled={busy}
              className="min-h-11 text-danger"
              onClick={() => {
                select({ action: "remove", key });
              }}
            >
              {t("passkeys.remove")}
            </button>
          </div>
        </article>
      ))}
      <button
        type="button"
        disabled={busy}
        className="action action-primary"
        onClick={() => {
          select({ action: "add" });
        }}
      >
        {t("passkeys.add")}
      </button>
      <button type="button" disabled={busy} className={action} onClick={back}>
        {t("auth.back")}
      </button>
    </>
  );
}
