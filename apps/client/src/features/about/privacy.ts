/** A heading and its paragraphs. URLs in a paragraph become links. */
export type PolicySection = { heading: string; paragraphs: string[] };

export const REPO_URL = "https://github.com/dev-reedus/rep-tile";
export const ISSUES_URL = `${REPO_URL}/issues`;

/**
 * The privacy policy, shown in the app and mirrored in /PRIVACY.md (a test
 * keeps them equal). After editing, regenerate PRIVACY.md from
 * privacyMarkdown() and change `updated`.
 */
export const PRIVACY: {
  updated: string;
  en: { title: string; sections: PolicySection[] };
  it: { title: string; sections: PolicySection[] };
} = {
  updated: "2026-12-16",
  en: {
    title: "RepTile privacy policy",
    sections: [
      {
        heading: "Who runs RepTile",
        paragraphs: [
          `RepTile is a free, open-source training diary made by George Caliment, Italy. Its source code is public: ${REPO_URL}`,
        ],
      },
      {
        heading: "Your data stays on your device",
        paragraphs: [
          "Everything you enter (workouts, sets, routines, custom exercises, notes and settings) is stored only on your device. This version of RepTile has no account and no server, and sends nothing anywhere.",
          "On the web, your data is kept in your browser's storage for this site.",
        ],
      },
      {
        heading: "No tracking",
        paragraphs: [
          "RepTile has no analytics, no ads, no crash reporting and no third-party services that collect data. The app stores and the site that serves the web version may keep their own usual records, such as downloads or access logs, under their own policies.",
        ],
      },
      {
        heading: "Your notes",
        paragraphs: [
          "Notes may contain personal or health details you choose to write. They are never analyzed or shared. They are included in your exports and deleted with the rest of your data.",
        ],
      },
      {
        heading: "You are in control",
        paragraphs: [
          "Settings → Your data lets you export everything (JSON, which can be imported again, or CSV) and import a backup.",
          "Uninstalling the app, or clearing its data or the site's data in your browser, deletes everything on that device. Keep a backup first if you want to keep your history.",
        ],
      },
      {
        heading: "Permissions",
        paragraphs: [
          "RepTile asks only for what its features need: notifications and exact alarms for the rest timer, keeping the screen awake during a workout, and access to files to save or share backups. They are used for nothing else.",
        ],
      },
      {
        heading: "Changes and contact",
        paragraphs: [
          "If this policy changes, the new version will be published here with a new date. Future versions may add an optional account and sync; this policy will be updated before that happens.",
          `Questions: open an issue at ${ISSUES_URL}`,
        ],
      },
    ],
  },
  it: {
    title: "Informativa sulla privacy di RepTile",
    sections: [
      {
        heading: "Chi gestisce RepTile",
        paragraphs: [
          `RepTile è un diario di allenamento gratuito e open source, realizzato da George Caliment, Italia. Il codice sorgente è pubblico: ${REPO_URL}`,
        ],
      },
      {
        heading: "I tuoi dati restano sul dispositivo",
        paragraphs: [
          "Tutto ciò che inserisci (allenamenti, serie, routine, esercizi personalizzati, note e impostazioni) è salvato solo sul tuo dispositivo. Questa versione di RepTile non ha account né server e non invia nulla da nessuna parte.",
          "Sul web, i dati sono conservati nello spazio di archiviazione del browser per questo sito.",
        ],
      },
      {
        heading: "Nessun tracciamento",
        paragraphs: [
          "RepTile non usa analisi statistiche, pubblicità, segnalazione degli arresti anomali né servizi di terze parti che raccolgono dati. Gli store delle app e il sito che ospita la versione web possono conservare i propri normali registri, come download o log di accesso, secondo le proprie informative.",
        ],
      },
      {
        heading: "Le tue note",
        paragraphs: [
          "Le note possono contenere dettagli personali o sulla salute che scegli di scrivere. Non vengono mai analizzate né condivise. Sono incluse nelle esportazioni e vengono eliminate insieme al resto dei dati.",
        ],
      },
      {
        heading: "Il controllo è tuo",
        paragraphs: [
          "Da Impostazioni → I tuoi dati puoi esportare tutto (JSON, che si può reimportare, o CSV) e importare un backup.",
          "Disinstallare l'app, o cancellarne i dati o quelli del sito nel browser, elimina tutto da quel dispositivo. Se vuoi conservare lo storico, fai prima un backup.",
        ],
      },
      {
        heading: "Permessi",
        paragraphs: [
          "RepTile chiede solo ciò che serve alle sue funzioni: notifiche e sveglie esatte per il timer di recupero, schermo sempre acceso durante l'allenamento e accesso ai file per salvare o condividere i backup. Non vengono usati per altro.",
        ],
      },
      {
        heading: "Modifiche e contatti",
        paragraphs: [
          "Se questa informativa cambia, la nuova versione sarà pubblicata qui con una nuova data. Le versioni future potranno aggiungere un account facoltativo e la sincronizzazione; l'informativa sarà aggiornata prima.",
          `Domande: apri una segnalazione su ${ISSUES_URL}`,
        ],
      },
    ],
  },
};

function sectionsMarkdown(sections: PolicySection[]): string {
  return sections
    .map((s) => `## ${s.heading}\n\n${s.paragraphs.join("\n\n")}\n\n`)
    .join("");
}

/** The policy as /PRIVACY.md: English, then Italian. */
export function privacyMarkdown(): string {
  const { updated, en, it } = PRIVACY;
  const md =
    `# ${en.title}\n\nLast updated: ${updated}\n\n${sectionsMarkdown(en.sections)}` +
    `---\n\n# ${it.title}\n\nUltimo aggiornamento: ${updated}\n\n${sectionsMarkdown(it.sections)}`;
  return `${md.trimEnd()}\n`;
}
