import { SyncControls } from "../../sync/SyncControls.tsx";
import { DbReactContext } from "../../db/react/context.ts";
import { pauseSync } from "../../sync/run.ts";
import { useContext, useState, useEffect, useEffectEvent } from "react";
import { useTranslation } from "react-i18next";
import { CompleteChallenge, EmailRequest, LoginRequest } from "@reptile/shared";
import { Popup } from "../../components/Popup.tsx";
import { refreshStore } from "../../platform/refreshStore.ts";
import {
  apiOrigin,
  AuthError,
  createSession,
  type Problem,
  type Profile,
  type Session,
} from "./session.ts";

const dev = import.meta.env.DEV && import.meta.env.MODE === "development";
const origin = apiOrigin(
  import.meta.env.VITE_API_ORIGIN ??
    (dev ? "http://localhost:3001" : undefined),
);
export const accounts = origin
  ? createSession(origin, refreshStore(origin))
  : null;
const primary = "action action-primary disabled:opacity-50";
const link =
  "min-h-11 rounded-xl px-2 font-medium text-accent disabled:opacity-50";
const field =
  "mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base";
type Step =
  "check" | "login" | "register" | "forgot" | "verify" | "reset" | "signed";
type Notice = "created" | "changed" | "sent";

export function AccountSettings({
  session = accounts,
}: {
  session?: Session | null;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!session) return null;
  return (
    <section className="card col-span-full flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1 basis-56">
        <h2 className="font-semibold">{t("auth.title")}</h2>
        <p className="mt-1 text-sm text-muted">{t("auth.description")}</p>
      </div>
      <button
        type="button"
        className="action action-tonal"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("auth.open")}
      </button>
      {open && (
        <AccountSheet
          session={session}
          close={() => {
            setOpen(false);
          }}
        />
      )}
    </section>
  );
}

export function AccountSheet({
  session,
  close,
  initial = "check",
  onSignedIn,
}: {
  session: Session;
  close: () => void;
  initial?: "check" | "login" | "register";
  onSignedIn?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [step, setStep] = useState<Step>(initial);
  const db = useContext(DbReactContext);
  const [owner, setOwner] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Problem | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const challenge = step === "verify" || step === "reset";
  function go(next: Step, message?: Notice) {
    setError(null);
    setNotice(message ?? null);
    setStep(next);
  }
  function show(profile: Profile | null) {
    setOwner(profile ? session.owner(profile.id) : "");
    setEmail(profile?.email ?? "");
    go(profile ? "signed" : "login");
  }
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof AuthError ? e.problem : "unavailable");
    } finally {
      setBusy(false);
    }
  }
  function check() {
    void run(async () => {
      show(await session.restore());
    });
  }
  const restored = useEffectEvent(show);
  // The account sheet checks its own session on open.
  useEffect(() => {
    // Welcome opens the selected form directly. Only Settings checks the current session.
    if (initial !== "check") return;
    let live = true;
    void session.restore().then(
      (profile) => {
        if (live) restored(profile);
      },
      (e: unknown) => {
        if (!live) return;
        const problem = e instanceof AuthError ? e.problem : "unavailable";
        // Keep the forms accessible for UI work without a running API.
        if (dev && problem === "unavailable") setStep("login");
        setError(problem);
      },
    );
    return () => {
      live = false;
    };
  }, [session, initial]);

  async function sendCode(route: "register" | "forgot") {
    if (!EmailRequest.safeParse({ email }).success)
      throw new AuthError("invalid");
    await session.code(route, email, i18n.language === "it" ? "it" : "en");
    go(route === "register" ? "verify" : "reset", "sent");
  }
  async function submit(data: FormData) {
    const entry = data.get("password");
    const password = typeof entry === "string" ? entry : "";
    if (step === "login") {
      if (!LoginRequest.safeParse({ email, password }).success)
        throw new AuthError("invalid");
      const profile = await session.login(email, password);
      if (!profile) throw new AuthError("expired");
      if (onSignedIn) onSignedIn();
      else show(profile);
    } else if (step === "register" || step === "forgot") await sendCode(step);
    else if (step === "verify" || step === "reset") {
      const code = data.get("token");
      const token = typeof code === "string" ? code.trim() : "";
      if (!CompleteChallenge.safeParse({ token, password }).success)
        throw new AuthError("invalid");
      await session.complete(step, token, password);
      go("login", step === "verify" ? "created" : "changed");
    }
  }

  return (
    <Popup label={t("auth.title")} onClose={close}>
      <div
        className="flex flex-col gap-3 p-3 [overflow-wrap:anywhere]"
        aria-busy={busy}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">{t("auth." + step)}</h2>
          <button type="button" className={link} onClick={close}>
            {t("auth.close")}
          </button>
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium">
            {t("auth." + error)}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-accent">
            {t("auth." + notice)}
          </p>
        )}
        {step === "check" ? (
          error && (
            <button className={primary} disabled={busy} onClick={check}>
              {t("auth.retry")}
            </button>
          )
        ) : step === "signed" ? (
          <>
            <p className="break-all font-medium">{email}</p>
            {db && <SyncControls owner={owner} session={session} />}
            <p className="text-sm text-muted">{t("auth.local")}</p>
            <button
              className={primary}
              disabled={busy}
              onClick={() => {
                void run(async () => {
                  if (db) await pauseSync(db, owner);
                  await session.logout();
                  show(null);
                });
              }}
            >
              {t("auth.logout")}
            </button>
          </>
        ) : (
          <form
            key={step}
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              void run(() => submit(data));
            }}
          >
            <fieldset disabled={busy} className="flex min-w-0 flex-col gap-3">
              {challenge ? (
                <>
                  <p className="text-sm break-words text-muted">
                    {t("auth.instructions")}
                  </p>
                  <label>
                    {t("auth.code")}
                    <input
                      className={field}
                      name="token"
                      autoComplete="one-time-code"
                      autoCapitalize="none"
                      spellCheck={false}
                      required
                    />
                  </label>
                </>
              ) : (
                <>
                  {step !== "login" && (
                    <p className="text-sm text-muted">{t("auth.delivery")}</p>
                  )}
                  <label>
                    {t("auth.email")}
                    <input
                      className={field}
                      type="email"
                      name="email"
                      autoComplete="username"
                      required
                      maxLength={254}
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                      }}
                    />
                  </label>
                </>
              )}
              {(challenge || step === "login") && (
                <label>
                  {t(challenge ? "auth.newPassword" : "auth.password")}
                  <input
                    className={field}
                    type="password"
                    name="password"
                    required
                    minLength={challenge ? 15 : 1}
                    maxLength={256}
                    autoComplete={
                      challenge ? "new-password" : "current-password"
                    }
                  />
                  {challenge && (
                    <span className="text-sm text-muted">
                      {t("auth.length")}
                    </span>
                  )}
                </label>
              )}
              <button type="submit" className={primary}>
                {t(
                  busy
                    ? "auth.wait"
                    : challenge || step === "login"
                      ? "auth." + step
                      : "auth.send",
                )}
              </button>
              {step === "login" ? (
                <div className="flex flex-wrap justify-between">
                  <button
                    type="button"
                    className={link}
                    onClick={() => {
                      go("register");
                    }}
                  >
                    {t("auth.register")}
                  </button>
                  <button
                    type="button"
                    className={link}
                    onClick={() => {
                      go("forgot");
                    }}
                  >
                    {t("auth.forgot")}
                  </button>
                </div>
              ) : (
                <>
                  {!challenge && (
                    <button
                      type="button"
                      className={link}
                      onClick={() => {
                        go(step === "register" ? "verify" : "reset");
                      }}
                    >
                      {t("auth.haveCode")}
                    </button>
                  )}
                  {challenge && email && (
                    <button
                      type="button"
                      className={link}
                      onClick={() => {
                        void run(() =>
                          sendCode(step === "verify" ? "register" : "forgot"),
                        );
                      }}
                    >
                      {t("auth.resend")}
                    </button>
                  )}
                  <button
                    type="button"
                    className={link}
                    onClick={() => {
                      go("login");
                    }}
                  >
                    {t("auth.back")}
                  </button>
                </>
              )}
            </fieldset>
          </form>
        )}
      </div>
    </Popup>
  );
}
