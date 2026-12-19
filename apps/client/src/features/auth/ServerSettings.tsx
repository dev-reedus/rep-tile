import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ServerInfo } from "@reptile/shared";
import { Popup } from "../../components/Popup.tsx";
import { customOrigin, useAccountServer } from "./AccountProvider.tsx";
import { AuthError, discoverServer } from "./session.ts";

const link =
  "min-h-11 rounded-xl px-2 font-semibold text-accent disabled:opacity-50";

export function ServerSettings({ close }: { close: () => void }) {
  const { t } = useTranslation();
  const { session, defaultOrigin, select } = useAccountServer();
  const [checking, setChecking] = useState(!!session);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState("");
  const [address, setAddress] = useState("");
  const [tested, setTested] = useState<{
    origin: string;
    info: ServerInfo;
  } | null>(null);
  useEffect(() => {
    if (!session) return;
    let live = true;
    void session.requireSignedOut().then(
      () => {
        if (live) setChecking(false);
      },
      (e: unknown) => {
        if (!live) return;
        setBlocked(true);
        setError(e instanceof AuthError ? "auth." + e.problem : "auth.storage");
        setChecking(false);
      },
    );
    return () => {
      live = false;
    };
  }, [session]);
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(
        e instanceof AuthError ? "auth." + e.problem : "auth.unavailable",
      );
    } finally {
      setBusy(false);
    }
  }
  function test(input: string) {
    setTested(null);
    const origin = customOrigin(input);
    if (!origin) {
      setError("server.invalid");
      return;
    }
    setAddress(origin);
    void run(async () => {
      const info = await discoverServer(origin);
      setTested({ origin, info });
    });
  }
  if (!select) return null;
  return (
    <Popup
      label={t("server.title")}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div
        className="flex flex-col gap-3 p-3 [overflow-wrap:anywhere]"
        aria-busy={checking || busy}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-bold">{t("server.title")}</h2>
          <button
            type="button"
            className={link}
            disabled={busy}
            onClick={close}
          >
            {t("auth.close")}
          </button>
        </div>
        {session && (
          <p className="text-sm text-muted">
            {t("server.current")} <bdi dir="ltr">{session.origin}</bdi>
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium">
            {t(error)}
          </p>
        )}
        {checking ? (
          <p role="status">{t("auth.wait")}</p>
        ) : (
          !blocked && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                test(address);
              }}
            >
              <fieldset disabled={busy} className="flex min-w-0 flex-col gap-3">
                <label>
                  {t("server.address")}
                  <input
                    className="mt-1 min-h-12 w-full rounded-xl border border-border bg-bg px-3 text-base"
                    inputMode="url"
                    dir="ltr"
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="https://api.example.com"
                    maxLength={512}
                    value={address}
                    onChange={(e) => {
                      setAddress(e.target.value);
                      setTested(null);
                      setError("");
                    }}
                  />
                </label>
                {tested ? (
                  <>
                    <div
                      role="status"
                      className="space-y-1 rounded-2xl bg-bg p-3"
                    >
                      <p className="text-sm font-semibold text-accent">
                        {t("server.compatible")}
                      </p>
                      <p className="font-bold">
                        <bdi>{tested.info.name}</bdi>
                      </p>
                      <p className="text-sm text-muted">
                        <bdi dir="ltr">{tested.origin}</bdi>
                      </p>
                      {tested.info.features.invitationRequired && (
                        <p className="text-sm">{t("auth.inviteOnly")}</p>
                      )}
                      {!tested.info.features.registration && (
                        <p className="text-sm">
                          {t("auth.registrationClosed")}
                        </p>
                      )}
                    </div>
                    <p className="text-sm">{t("server.warning")}</p>
                    <p className="text-sm text-muted">{t("server.diary")}</p>
                    <button
                      type="button"
                      className="action action-primary"
                      onClick={() => {
                        void run(async () => {
                          await select(tested.origin);
                          close();
                        });
                      }}
                    >
                      {t("server.use")}
                    </button>
                  </>
                ) : (
                  <button type="submit" className="action action-primary">
                    {t(busy ? "auth.wait" : "server.test")}
                  </button>
                )}
                {session?.origin !== defaultOrigin && defaultOrigin && (
                  <button
                    type="button"
                    className={link}
                    onClick={() => {
                      test(defaultOrigin);
                    }}
                  >
                    {t("server.restore")}
                  </button>
                )}
                {session && !defaultOrigin && (
                  <button
                    type="button"
                    className={link}
                    onClick={() => {
                      void run(async () => {
                        await select(null);
                        close();
                      });
                    }}
                  >
                    {t("server.remove")}
                  </button>
                )}
              </fieldset>
            </form>
          )
        )}
      </div>
    </Popup>
  );
}
