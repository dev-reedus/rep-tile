import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Gecko } from "../../components/Gecko.tsx";
import { useDbAction } from "../../db/react/hooks.ts";
import { PrivacySheet } from "../about/PrivacySheet.tsx";
import { accounts, AccountSheet } from "./AccountSettings.tsx";

const primary =
  "min-h-13 w-full rounded-2xl bg-accent px-5 py-3 font-bold text-bg disabled:opacity-60";
const secondary =
  "min-h-13 w-full rounded-2xl border border-accent bg-accent/5 px-5 py-3 font-bold text-text disabled:opacity-60";

export function WelcomeScreen({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const action = useDbAction();
  const [sheet, setSheet] = useState<"register" | "login" | "privacy" | null>(
    null,
  );
  function close() {
    setSheet(null);
  }
  function finish() {
    action.run(
      (ctx) => ctx.db.run("UPDATE device SET welcome_complete = 1"),
      onDone,
    );
  }
  return (
    <>
      <main
        className="flex min-h-dvh flex-col items-center justify-center px-[max(1.5rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center [overflow-wrap:anywhere]"
        inert={sheet !== null}
      >
        <div className="panel-enter grid w-full max-w-sm items-center gap-y-3 lg:max-w-4xl lg:grid-cols-2 lg:gap-x-16 lg:text-left">
          <p className="flex items-center justify-center gap-2 text-2xl font-bold tracking-tight lg:justify-start">
            <img
              src="/icons/icon-192.png"
              alt=""
              className="size-10 rounded-xl"
            />
            {t("app.name")}
          </p>
          <div className="relative isolate mx-auto grid w-[min(60vw,clamp(7rem,70dvh_-_18rem,30dvh),16rem)] place-items-center lg:col-start-2 lg:row-start-1 lg:row-end-4 lg:w-full">
            <div
              aria-hidden="true"
              className="absolute -z-10 size-[94%] rounded-full border border-accent/15 bg-accent/5 ring-[1rem] ring-accent/[0.03] lg:ring-[2rem]"
            />
            <Gecko pose="welcome" decorative className="aspect-square w-full" />
          </div>
          <div>
            <h1 className="text-[clamp(2rem,8vw,2.6rem)] leading-[1.07] font-extrabold tracking-tight lg:text-5xl">
              {t("welcome.training")}
              <br />
              <span className="text-accent">{t("welcome.progress")}</span>
            </h1>
            <p className="mt-3 leading-normal text-muted">
              {t(accounts ? "welcome.description" : "welcome.local")}
            </p>
          </div>
          <div className="flex flex-col gap-3 pt-2">
            {accounts && (
              <button
                className={primary}
                disabled={action.pending}
                onClick={() => {
                  setSheet("register");
                }}
              >
                {t("auth.register")}
              </button>
            )}
            <button
              className={accounts ? secondary : primary}
              disabled={action.pending}
              onClick={finish}
            >
              {t("welcome.offline")}
            </button>
            {accounts && (
              <p className="text-sm text-muted">
                {t("welcome.existing")}{" "}
                <button
                  className="min-h-11 px-1 font-bold text-accent"
                  disabled={action.pending}
                  onClick={() => {
                    setSheet("login");
                  }}
                >
                  {t("auth.login")}
                </button>
              </p>
            )}
          </div>
        </div>
        <button
          className="mt-3 min-h-11 px-4 text-sm text-muted underline underline-offset-4 lg:mt-12"
          onClick={() => {
            setSheet("privacy");
          }}
        >
          {t("about.privacy")}
        </button>
      </main>
      {sheet === "privacy" ? (
        <PrivacySheet onClose={close} />
      ) : (
        sheet &&
        accounts && (
          <AccountSheet
            session={accounts}
            initial={sheet}
            onSignedIn={finish}
            close={close}
          />
        )
      )}
    </>
  );
}
