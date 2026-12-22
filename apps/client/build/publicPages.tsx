import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "vite";
import {
  PRIVACY,
  PRIVACY_EMAIL,
  SUPPORT_EMAIL,
  linkParts,
} from "../src/features/about/privacy.ts";

const copy = {
  en: {
    language: "Italiano",
    updated: "Last updated",
    privacy: "Privacy policy",
    title: "Delete your RepTile account",
    action: "Open settings",
    link: "Account deletion",
    intro:
      "You can delete your account from a browser or the mobile app. You’ll need your current password.",
    steps: [
      "Open Settings and choose Manage account. If you see the welcome screen first, sign in there.",
      "Check the email address of the signed-in account. If you need a new password, choose Forgot password? on the sign-in screen.",
      "Choose Delete account, enter your password and confirm. Only select the option to erase this device if you also want to remove its local diary, including unsynced changes.",
    ],
    request: "Request deletion by email",
    instructions:
      "For an account on the official RepTile service, write from your registered address and ask us to delete your account and synced data. We’ll verify ownership before deletion. Never include your password, codes or diary.",
    help: "For general help, contact",
    scope: "What happens to your data",
    removed:
      "RepTile permanently removes your account, active sessions and synced diary from the server. Export a copy first if you want to keep it.",
    kept: "Local diaries on other devices and files you exported stay where you saved them. Encrypted server backups normally retain earlier copies for up to 30 days. Failed backup jobs or custom server policies can extend that period.",
    other: "Other ways to use RepTile",
    custom:
      "If you chose a custom server, use Manage account on a device connected to that server or contact its operator directly.",
    offline:
      "If you only used RepTile offline, you have no account to delete. To erase your diary, clear RepTile’s app data or the browser’s site data. Delete any exported files separately.",
  },
  it: {
    language: "English",
    updated: "Ultimo aggiornamento",
    privacy: "Informativa sulla privacy",
    title: "Elimina il tuo account RepTile",
    action: "Apri le impostazioni",
    link: "Eliminazione account",
    intro:
      "Puoi eliminare il tuo account dal browser o dall’app. Ti servirà la password attuale.",
    steps: [
      "Apri Impostazioni e scegli Gestisci account. Se vedi prima la schermata di benvenuto, accedi da lì.",
      "Controlla l’indirizzo email dell’account. Se ti serve una nuova password, scegli Password dimenticata? nella schermata di accesso.",
      "Scegli Elimina account, inserisci la password e conferma. Seleziona l’opzione per cancellare i dati sul dispositivo solo se vuoi eliminare anche il diario locale, comprese le modifiche non sincronizzate.",
    ],
    request: "Richiedi l’eliminazione via email",
    instructions:
      "Se hai un account sul servizio ufficiale RepTile, scrivi dall’indirizzo registrato e chiedi di eliminare l’account e i dati sincronizzati. Prima di procedere verificheremo che l’account sia tuo. Non inviare password, codici o il diario.",
    help: "Per assistenza, scrivi a",
    scope: "Cosa succede ai tuoi dati",
    removed:
      "RepTile elimina definitivamente dal server l’account, le sessioni attive e il diario sincronizzato. Se vuoi conservarne una copia, esportala prima.",
    kept: "I diari locali sugli altri dispositivi e i file esportati rimangono dove li hai salvati. I backup cifrati del server in genere conservano copie precedenti per un massimo di 30 giorni. Errori di backup o regole diverse del gestore possono prolungare questo periodo.",
    other: "Altri modi di usare RepTile",
    custom:
      "Se hai scelto un server personalizzato, usa Gestisci account su un dispositivo collegato a quel server o contatta direttamente il gestore.",
    offline:
      "Se hai usato RepTile solo offline, non hai un account da eliminare. Per cancellare il diario, elimina i dati dell’app o i dati del sito nel browser. Cancella separatamente i file esportati.",
  },
};
type Language = keyof typeof copy;

function documentFor(
  lang: Language,
  page: "privacy" | "delete-account",
  styles: string,
) {
  const text = copy[lang];
  const policy = PRIVACY[lang];
  const privacy = page === "privacy";
  const prefix = lang === "it" ? "/it" : "";
  const title = privacy ? policy.title : text.title;
  return (
    "<!doctype html>" +
    renderToStaticMarkup(
      <html lang={lang}>
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="referrer" content="no-referrer" />
          <title>{title}</title>
          <link rel="icon" href="/icons/icon-192.png" />
          <style>{styles}</style>
        </head>
        <body>
          <header>
            <a className="brand" href="/">
              <img width="42" height="42" alt="" src="/icons/icon-192.png" />
              RepTile
            </a>
            <a
              href={`${lang === "en" ? "/it" : ""}/${page}`}
              lang={lang === "en" ? "it" : "en"}
            >
              {text.language}
            </a>
          </header>
          <main>
            <h1>{title}</h1>
            {privacy ? (
              <>
                <p className="date">
                  {text.updated}{" "}
                  <time dateTime={PRIVACY.updated}>
                    {new Intl.DateTimeFormat(lang, {
                      dateStyle: "long",
                      timeZone: "UTC",
                    }).format(new Date(PRIVACY.updated))}
                  </time>
                </p>
                <a href={prefix + "/delete-account"}>{text.link} →</a>
                {policy.sections.map((s) => (
                  <section key={s.heading}>
                    <h2>{s.heading}</h2>
                    {s.paragraphs.map((p) => (
                      <p key={p}>
                        {linkParts(p).map((part) =>
                          part.url ? (
                            <a key={part.url} href={part.url} rel="noreferrer">
                              {part.text}
                            </a>
                          ) : (
                            part.text
                          ),
                        )}
                      </p>
                    ))}
                  </section>
                ))}
              </>
            ) : (
              <>
                <p>{text.intro}</p>
                <ol>
                  {text.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <a className="action" href="/settings">
                  {text.action} →
                </a>
                <section>
                  <h2>{text.request}</h2>
                  <a
                    href={
                      "mailto:" +
                      PRIVACY_EMAIL +
                      "?subject=" +
                      encodeURIComponent("RepTile – " + text.link)
                    }
                  >
                    {PRIVACY_EMAIL}
                  </a>
                  <p>{text.instructions}</p>
                  <p>
                    {text.help}{" "}
                    <a href={"mailto:" + SUPPORT_EMAIL}>{SUPPORT_EMAIL}</a>.
                  </p>
                </section>
                <section>
                  <h2>{text.scope}</h2>
                  <p>{text.removed}</p>
                  <p>{text.kept}</p>
                </section>
                <section>
                  <h2>{text.other}</h2>
                  <p>{text.custom}</p>
                  <p>{text.offline}</p>
                </section>
              </>
            )}
          </main>
          <footer>
            <a href={prefix + (privacy ? "/delete-account" : "/privacy")}>
              {privacy ? text.link : text.privacy}
            </a>
          </footer>
        </body>
      </html>,
    )
  );
}

// These URLs must work without JavaScript, a diary database or an account session.
export function publicPages(cssFile: string): Plugin {
  const styles = readFileSync(cssFile, "utf8");
  const pages = new Map<string, string>();
  for (const lang of ["en", "it"] as const) {
    for (const page of ["privacy", "delete-account"] as const) {
      pages.set(
        (lang === "it" ? "it/" : "") + page,
        documentFor(lang, page, styles),
      );
    }
  }
  return {
    name: "reptile-public-pages",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0]?.slice(1).replace(/\/$/, "");
        const html = path && pages.get(path);
        if (!html) {
          next();
          return;
        }
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(html);
      });
    },
    generateBundle() {
      for (const [path, source] of pages)
        this.emitFile({ type: "asset", fileName: path + ".html", source });
    },
  };
}
