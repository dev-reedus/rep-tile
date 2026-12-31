import { PasskeyManager } from "./PasskeyManager.tsx";
import { syncState } from "../../sync/diary.ts";
import { usePlatform } from "../../platform/PlatformContext.tsx";
import { clearRestStorage } from "../rest/restStore.ts";
import { readExport } from "../data/importJson.ts";
import { exportFileName } from "../data/format.ts";
import { finishAccountExit } from "./localDiary.ts";
import { SyncControls } from "../../sync/SyncControls.tsx";
import { DbReactContext } from "../../db/react/context.ts";
import { pauseSync } from "../../sync/run.ts";
import { useContext, useState, useEffect, useEffectEvent } from "react";
import { useTranslation } from "react-i18next";
import { EmailRequest, LoginRequest } from "@reptile/shared";
import { Popup } from "../../components/Popup.tsx";
import { useAccountServer } from "./AccountProvider.tsx";
import { ServerSettings } from "./ServerSettings.tsx";
import {
  AuthError,
  type Problem,
  type Profile,
  type Session,
} from "./session.ts";

const dev = import.meta.env.DEV && import.meta.env.MODE === "development";
const primary = "action action-primary disabled:opacity-50";
const link =
  "min-h-11 rounded-xl px-2 font-medium text-accent disabled:opacity-50";
const field =
  "mt-1 min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-base";
type Step =
  | "check"
  | "login"
  | "register"
  | "forgot"
  | "verify"
  | "reset"
  | "signed"
  | "passkeys"
  | "logout"
  | "delete";
type Notice = "created" | "changed" | "sent" | "deleted" | "exported";

export function AccountSettings({
  session: provided,
}: {
  session?: Session | null;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [serverOpen, setServerOpen] = useState(false);
  const server = useAccountServer();
  const session = provided === undefined ? server.session : provided;
  if (!session && !server.select) return null;
  return (
    <section className="card col-span-full flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1 basis-56">
        <h2 className="font-semibold">{t("auth.title")}</h2>
        <p className="mt-1 text-sm text-muted">{t("auth.description")}</p>
      </div>
      {session && (
        <button
          type="button"
          className="action action-tonal"
          onClick={() => {
            setOpen(true);
          }}
        >
          {t("auth.open")}
        </button>
      )}
      {server.select && (
        <div className="flex w-full flex-wrap items-center justify-between gap-1 border-t border-border pt-2 text-sm">
          {session && (
            <bdi dir="ltr" className="break-all text-muted">
              {session.origin}
            </bdi>
          )}
          <button
            type="button"
            className={link}
            onClick={() => {
              setServerOpen(true);
            }}
          >
            {t(session ? "server.change" : "server.custom")}
          </button>
        </div>
      )}
      {serverOpen && (
        <ServerSettings
          close={() => {
            setServerOpen(false);
          }}
        />
      )}
      {open && session && (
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
  const server = useAccountServer();
  const [step, setStep] = useState<Step>(initial);
  const db = useContext(DbReactContext);
  const { files, notifications } = usePlatform();
  const [allowWipe, setAllowWipe] = useState(false);
  const [wipe, setWipe] = useState(false);
  const [supported, setSupported] = useState(false);
  const [keys, setKeys] = useState<Awaited<ReturnType<Session["passkeys"]>>>(
    [],
  );
  useEffect(() => {
    let live = true;
    void session.supportsPasskeys().then((ok) => {
      if (live) setSupported(ok);
    });
    return () => {
      live = false;
    };
  }, [session]);
  const [owner, setOwner] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [policy, setPolicy] = useState<"open" | "closed" | "invite">("open");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Problem | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!resendAt) return;
    const id = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) window.clearInterval(id);
    }, 1000);
    return () => {
      window.clearInterval(id);
    };
  }, [resendAt]);
  const challenge = step === "verify" || step === "reset";
  useEffect(() => {
    if (step !== "register") return;
    let live = true;
    void session.registrationInfo().then(
      ({ features }) => {
        if (live)
          setPolicy(
            !features.registration
              ? "closed"
              : features.invitationRequired
                ? "invite"
                : "open",
          );
      },
      () => {
        // Older web deployments can still enforce registration on submission.
      },
    );
    return () => {
      live = false;
    };
  }, [session, step]);
  function go(next: Step, message?: Notice) {
    if (next !== "verify") setInviteCode("");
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
      if (e instanceof AuthError && e.problem === "invitationRequired")
        setPolicy("invite");
      if (e instanceof AuthError && e.problem === "registrationClosed") {
        setPolicy("closed");
        setInviteCode("");
      } else setError(e instanceof AuthError ? e.problem : "unavailable");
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

  async function serverExport() {
    const text = await session.serverExport(owner);
    const result = readExport(text);
    if (!result.ok) throw new AuthError("incomplete");
    const name = exportFileName(
      "json",
      new Date(result.file.exported_at),
    ).replace("reptile-", "reptile-server-");
    if (
      (await files.share({ name, text, mime: "application/json" })) === "shared"
    )
      setNotice("exported");
  }
  function confirmExit(action: "logout" | "delete") {
    void run(async () => {
      const state = db ? await syncState(db.db) : undefined;
      setAllowWipe(!!db && (!state || state.owner === owner));
      setWipe(false);
      go(action);
    });
  }
  async function exitAccount(action: "logout" | "delete", form: FormData) {
    let cleared: boolean;
    if (action === "delete") {
      const password = form.get("password");
      if (typeof password !== "string" || !password)
        throw new AuthError("invalid");
      cleared = await session.deleteAccount(owner, password);
    } else {
      if (db) await pauseSync(db, owner);
      cleared = await session.logout();
    }
    show(null);
    if (action === "delete") setNotice("deleted");
    try {
      if (db) {
        if (action === "delete") await pauseSync(db, owner);
        await finishAccountExit(db, owner, action, wipe);
        if (wipe) {
          try {
            await notifications.cancel();
            clearRestStorage(localStorage);
          } finally {
            window.location.reload();
          }
        }
      }
    } catch {
      throw new AuthError("cleanup");
    }
    if (!cleared) throw new AuthError("cleanup");
  }

  async function sendCode(route: "register" | "forgot") {
    if (!EmailRequest.safeParse({ email }).success)
      throw new AuthError("invalid");
    await session.code(
      route,
      email,
      i18n.language === "it" ? "it" : "en",
      inviteCode.trim(),
    );
    if (route === "register") {
      setRemaining(60);
      setResendAt(Date.now() + 60000);
    }
    go(route === "register" ? "verify" : "reset", "sent");
  }
  function signedIn(profile: Profile | null) {
    if (!profile) throw new AuthError("expired");
    if (onSignedIn) onSignedIn();
    else show(profile);
  }
  async function submit(data: FormData) {
    const entry = data.get("password");
    const password = typeof entry === "string" ? entry : "";
    if (step === "login") {
      if (!LoginRequest.safeParse({ email, password }).success)
        throw new AuthError("invalid");
      signedIn(await session.login(email, password));
    } else if (step === "register" || step === "forgot") await sendCode(step);
    else if (step === "verify" || step === "reset") {
      const code = data.get("token");
      const token = typeof code === "string" ? code.trim() : "";
      await session.complete(step, {
        email,
        token,
        password,
        inviteCode: inviteCode.trim(),
      });
      go("login", step === "verify" ? "created" : "changed");
    }
  }

  return (
    <Popup
      size="form"
      label={t("auth.title")}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div
        className="flex flex-col gap-3 p-3 [overflow-wrap:anywhere]"
        aria-busy={busy}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">{t("auth." + step)}</h2>
          <button
            type="button"
            className={link}
            disabled={busy}
            onClick={close}
          >
            {t("auth.close")}
          </button>
        </div>
        {server.select && (
          <bdi dir="ltr" className="text-sm text-muted">
            {session.origin}
          </bdi>
        )}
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
        ) : step === "passkeys" ? (
          <PasskeyManager
            session={session}
            owner={owner}
            initial={keys}
            clearError={() => {
              setError(null);
            }}
            busy={busy}
            run={run}
            back={() => {
              go("signed");
            }}
          />
        ) : step === "signed" ? (
          <>
            <p className="break-all font-medium">{email}</p>
            {supported && (
              <button
                type="button"
                className="action action-tonal"
                disabled={busy}
                onClick={() => {
                  void run(async () => {
                    setKeys(await session.passkeys(owner));
                    go("passkeys");
                  });
                }}
              >
                {t("auth.passkeys")}
              </button>
            )}
            {db && <SyncControls owner={owner} session={session} />}
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-sm text-muted">{t("auth.serverCopy")}</p>
              <button
                type="button"
                className="action action-tonal w-full"
                disabled={busy}
                onClick={() => {
                  void run(serverExport);
                }}
              >
                {t("auth.export")}
              </button>
            </div>
            <button
              type="button"
              className={primary}
              disabled={busy}
              onClick={() => {
                confirmExit("logout");
              }}
            >
              {t("auth.logout")}
            </button>
            <button
              type="button"
              className="action text-danger"
              disabled={busy}
              onClick={() => {
                confirmExit("delete");
              }}
            >
              {t("auth.delete")}
            </button>
          </>
        ) : step === "logout" || step === "delete" ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              void run(() => exitAccount(step, data));
            }}
          >
            <fieldset disabled={busy} className="flex min-w-0 flex-col gap-3">
              <p className="break-all font-medium">{email}</p>
              <p>
                {t(
                  step === "delete"
                    ? "auth.deleteWarning"
                    : "auth.logoutWarning",
                )}
              </p>
              {step === "delete" && (
                <label>
                  {t("auth.password")}
                  <input
                    required
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    maxLength={256}
                    className={field}
                  />
                </label>
              )}
              {allowWipe && (
                <label className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-accent"
                    checked={wipe}
                    onChange={(event) => {
                      setWipe(event.target.checked);
                    }}
                  />
                  {t("auth.wipe")}
                </label>
              )}
              <p
                className={wipe ? "text-sm text-danger" : "text-sm text-muted"}
              >
                {t(wipe ? "auth.wipeWarning" : "auth.local")}
              </p>
              <button
                type="submit"
                className={
                  step === "delete" || wipe
                    ? "action bg-danger text-bg"
                    : primary
                }
              >
                {t(
                  step === "delete"
                    ? "auth.deleteConfirm"
                    : wipe
                      ? "auth.logoutWipe"
                      : "auth.logoutKeep",
                )}
              </button>
              <button
                type="button"
                className="action action-tonal"
                onClick={() => {
                  go("signed");
                }}
              >
                {t("data.cancel")}
              </button>
            </fieldset>
          </form>
        ) : (step === "register" || step === "verify") &&
          policy === "closed" ? (
          <>
            <p role="status">{t("auth.registrationClosed")}</p>
            <button
              type="button"
              className={primary}
              onClick={() => {
                go("login");
              }}
            >
              {t("auth.back")}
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
              {step === "login" && supported && (
                <button
                  type="button"
                  className="action action-tonal"
                  onClick={() => {
                    void run(async () => {
                      signedIn(await session.passkeyLogin());
                    });
                  }}
                >
                  {t("passkeys.login")}
                </button>
              )}
              {step === "reset" && (
                <p className="text-sm text-muted">{t("passkeys.reset")}</p>
              )}
              {!challenge && step !== "login" && (
                <p className="text-sm text-muted">{t("auth.delivery")}</p>
              )}
              {step !== "reset" && (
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
              )}
              {challenge && (
                <>
                  <p className="text-sm break-words text-muted">
                    {t(
                      step === "verify"
                        ? "auth.verifyInstructions"
                        : "auth.instructions",
                    )}
                  </p>
                  <label>
                    {t("auth.code")}
                    <input
                      key={step === "verify" ? resendAt : step}
                      className={step === "verify" ? "signup-code" : field}
                      name="token"
                      autoComplete="one-time-code"
                      autoCapitalize="none"
                      spellCheck={false}
                      inputMode={step === "verify" ? "numeric" : undefined}
                      pattern={step === "verify" ? "[0-9]{6}" : undefined}
                      maxLength={step === "verify" ? 6 : undefined}
                      required
                    />
                  </label>
                </>
              )}
              {(step === "register" || step === "verify") &&
                policy === "invite" && (
                  <label>
                    {t("auth.inviteCode")}
                    <input
                      className={field}
                      type="password"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      required
                      maxLength={128}
                      value={inviteCode}
                      onChange={(event) => {
                        setInviteCode(event.target.value);
                      }}
                    />
                  </label>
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
                      disabled={step === "verify" && remaining > 0}
                      onClick={() => {
                        void run(() =>
                          sendCode(step === "verify" ? "register" : "forgot"),
                        );
                      }}
                    >
                      {step === "verify" && remaining > 0
                        ? t("auth.resendIn", { seconds: remaining })
                        : t("auth.resend")}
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
