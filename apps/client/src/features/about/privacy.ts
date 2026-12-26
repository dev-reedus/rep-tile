/** A heading and its paragraphs. URLs in a paragraph become links. */
export type PolicySection = { heading: string; paragraphs: string[] };

export const REPO_URL = "https://github.com/dev-reedus/rep-tile";
export const PRIVACY_EMAIL = "privacy@reedus.dev";
export const SUPPORT_EMAIL = "support@reedus.dev";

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
  updated: "2026-12-26",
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
        heading: "Local storage and optional sync",
        paragraphs: [
          "Workouts, sets, plans, routines, custom exercises, notes and settings stay on your device unless you enable sync in Manage account.",
          "Enabling sync merges your diary with the configured server and other devices linked to your account. The server operator can read this data, including notes and deleted records. RepTile syncs automatically while signed in. Pausing or signing out stops future syncs on that device. The server clears deleted content after 90 days, counting from receipt. It retains IDs, deletion times and sync metadata. Exercises and routines used by visible entries keep their details.",
          "If you turned on your phone's own backup (iCloud or Google), it may include RepTile's data, under your account's terms.",
          "On the web, your local diary stays in your browser’s storage for that site.",
        ],
      },
      {
        heading: "Optional accounts",
        paragraphs: [
          "On mobile, account and sync requests use HTTPS. Deleting an account removes it from the active database immediately. The standard encrypted backup job keeps the last 30 days of snapshots. Copies can remain longer if the job fails or your server operator uses a different policy. Contact your server operator about retention or to request deletion if you cannot use the app. Never post passwords, codes or diary data in a public issue.",
          "On mobile, you can scan a server QR code instead of typing the address. RepTile asks for camera access only when you choose to scan. It reads frames on this device without saving or uploading them. Scanning fills in the address. You decide whether to test the connection.",
          "On Android and iOS, you can choose your own account server. Testing a connection contacts the address you enter and reveals your IP address to that server. The test sends no credentials or diary data. The app saves the selected address on this device. Choose a trusted operator because the server receives your sign-in details and can read synced data. Its own privacy and retention policies may differ.",
          "Where available, opening Manage account contacts the configured server to check your session. If you create an account, that server stores your email address and a password hash. The server’s email provider (Resend or an SMTP relay) receives your address and the message to deliver verification and password reset codes. Registration codes expire after 10 minutes and password reset codes after 15 minutes.",
          "If you add a passkey, the server stores its public key, credential ID, name, creation date, domain and signature counter. Your passkey provider manages the private key. RepTile receives no fingerprint, face scan or device PIN. Removing a passkey or resetting your password removes the corresponding server records. Your provider may keep its own copy.",
          "Sessions last up to 30 days. The browser keeps a secure cookie and the mobile app uses protected device storage. Sign out before uninstalling because iOS Keychain entries can survive removal. In Manage account, you can export the synced diary as JSON or confirm your password to permanently delete the account, server diary and all sessions. Signing out or deleting your account keeps the diary on this device unless you choose to remove it, including unsynced changes. Other devices, exported files and independent backups keep their copies.",
        ],
      },
      {
        heading: "No tracking",
        paragraphs: [
          "RepTile has no analytics, no ads and no crash reporting. The app stores may keep their own usual records, such as downloads, under their own policies. The web server and API supplied with RepTile disable routine access logging. Hosting providers and reverse proxies may log requests separately. Ask your server operator which records they keep and for how long.",
        ],
      },
      {
        heading: "Your notes",
        paragraphs: [
          "Notes may contain personal or health details you choose to write. RepTile does not analyze them. Deleting a workout, exercise entry, plan or routine hides it but keeps its data on this device for undo. New JSON backups keep deleted records, including names and titles, but omit their notes. In Settings, Clear deleted data removes details such as titles, notes, custom exercise names and set values from deleted entries on this device. Deleted custom exercises still used by a workout or routine keep their details. IDs, links and deletion timestamps remain. Merge cannot restore cleared entries on this device. Replace can restore them from an earlier backup. Earlier backups are unchanged. CSV includes notes from completed, visible workout entries.",
        ],
      },
      {
        heading: "You are in control",
        paragraphs: [
          "Settings → Your data lets you export your diary (JSON, which can be imported again, or CSV) and import a backup.",
          "Uninstalling the app, or clearing its data or the site's data in your browser, removes the local diary. Keep a backup first if you want to keep your history.",
          "Files saved outside the app stay until you delete them: backups you exported or shared, and the safety copy RepTile saves before an import replaces your data (in the Documents folder on Android, in Downloads on the web).",
        ],
      },
      {
        heading: "Permissions",
        paragraphs: [
          "RepTile asks only for what its features need: notifications and alarms for the rest timer (also after the phone restarts), vibration for haptic feedback, keeping the screen awake during a workout, and access to files to save or share backups. Internet access supports links you open, exercise media on the web and optional account actions.",
        ],
      },
      {
        heading: "Changes and contact",
        paragraphs: [
          "If this policy changes, the new version will be published here with a new date.",
          `For privacy questions or account deletion requests on the RepTile service operated by George Caliment, email ${PRIVACY_EMAIL}. For general help, email ${SUPPORT_EMAIL}. If you use another server, contact its operator. Never send passwords, verification codes or diary files.`,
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
        heading: "Archivio locale e sincronizzazione facoltativa",
        paragraphs: [
          "Allenamenti, serie, piani, routine, esercizi personalizzati, note e impostazioni restano sul dispositivo a meno che tu non attivi la sincronizzazione in Gestisci account.",
          "Attivando la sincronizzazione, il diario viene unito ai dati sul server configurato e sugli altri dispositivi collegati al tuo account. Il gestore del server può leggere questi dati, incluse le note e le voci eliminate. RepTile sincronizza automaticamente mentre hai effettuato l’accesso. La pausa o l’uscita interrompe le sincronizzazioni su quel dispositivo. Il server rimuove i contenuti eliminati dopo 90 giorni dalla ricezione. Conserva identificativi, date di eliminazione e metadati di sincronizzazione. Gli esercizi e le routine usati da voci visibili mantengono i dettagli.",
          "Se hai attivato il backup del telefono (iCloud o Google), può includere i dati di RepTile, secondo i termini del tuo account.",
          "Sul web, il diario locale rimane nello spazio di archiviazione del browser per quel sito.",
        ],
      },
      {
        heading: "Account facoltativi",
        paragraphs: [
          "Sul telefono le richieste per l’account e la sincronizzazione usano HTTPS. L’eliminazione di un account lo rimuove subito dal database attivo. La procedura standard di backup cifrato conserva le copie degli ultimi 30 giorni. Le copie possono rimanere più a lungo se la procedura non riesce o il gestore applica regole diverse. Contatta il gestore del server per conoscere i tempi di conservazione o per richiedere l’eliminazione se non puoi usare l’app. Non pubblicare password, codici o dati del diario nelle segnalazioni pubbliche.",
          "Sul telefono puoi scansionare un codice QR invece di digitare l’indirizzo del server. RepTile chiede l’accesso alla fotocamera solo quando scegli di eseguire la scansione. Analizza le immagini sul dispositivo senza salvarle né inviarle. La scansione compila il campo dell’indirizzo. Decidi tu se verificare la connessione.",
          "Su Android e iOS puoi scegliere il server dell’account. La verifica della connessione contatta l’indirizzo inserito e comunica al server il tuo indirizzo IP. La verifica non invia credenziali né dati del diario. L’app salva l’indirizzo scelto su questo dispositivo. Scegli un gestore di fiducia perché il server riceve le credenziali di accesso e può leggere i dati sincronizzati. Le sue regole sulla privacy e sulla conservazione dei dati possono essere diverse.",
          "Dove disponibile, aprire Gestisci account contatta il server configurato per verificare la sessione. Se crei un account, il server conserva il tuo indirizzo email e un hash della password. Il servizio email del server (Resend o un relay SMTP) riceve il tuo indirizzo e il messaggio per consegnare i codici di verifica e di reimpostazione della password. I codici di registrazione scadono dopo 10 minuti e quelli di reimpostazione della password dopo 15 minuti.",
          "Se aggiungi una passkey, il server conserva la chiave pubblica, l’identificativo della credenziale, il nome, la data di creazione, il dominio e il contatore delle firme. Il gestore delle passkey custodisce la chiave privata. RepTile non riceve impronte digitali, scansioni del volto o il PIN del dispositivo. Rimuovendo una passkey o reimpostando la password elimini i relativi dati dal server. Il gestore può conservarne una copia.",
          "Le sessioni durano fino a 30 giorni. Il browser conserva un cookie sicuro e l’app usa l’archivio protetto del dispositivo. Esci prima di disinstallare l’app perché i dati nel portachiavi di iOS possono restare dopo la rimozione. In Gestisci account puoi esportare il diario sincronizzato in formato JSON o confermare la password per eliminare definitivamente l’account, il diario sul server e tutte le sessioni. Se esci o elimini l’account, il diario resta su questo dispositivo a meno che tu non scelga di rimuoverlo, incluse le modifiche non sincronizzate. Le copie sugli altri dispositivi, i file esportati e i backup indipendenti rimangono.",
        ],
      },
      {
        heading: "Nessun tracciamento",
        paragraphs: [
          "RepTile non usa analisi statistiche, pubblicità né segnalazioni degli arresti anomali. Gli store delle app possono conservare i propri normali registri, come i download, secondo le proprie informative. Il server web e le API forniti con RepTile disattivano i normali registri di accesso. I fornitori di hosting e i proxy inversi possono registrare separatamente le richieste. Chiedi al gestore del server quali dati conserva e per quanto tempo.",
        ],
      },
      {
        heading: "Le tue note",
        paragraphs: [
          "Le note possono contenere dettagli personali o sulla salute che scegli di scrivere. RepTile non le analizza. Quando elimini un allenamento, una voce di esercizio, un piano o una routine, i dati restano sul dispositivo per consentirti di annullare l’eliminazione. I nuovi backup JSON conservano i dati eliminati, inclusi nomi e titoli, ma ne escludono le note. In Impostazioni, Cancella dati eliminati rimuove da questo dispositivo dettagli come titoli, note, nomi degli esercizi personalizzati e valori delle serie eliminate. Gli esercizi personalizzati eliminati ancora usati in un allenamento o una routine conservano i loro dettagli. Restano gli identificativi, i collegamenti e le date di eliminazione. Unisci non ripristina le voci cancellate su questo dispositivo. Sostituisci può ripristinarle da un backup precedente. I backup precedenti restano invariati. Il CSV include le note delle voci visibili degli allenamenti completati.",
        ],
      },
      {
        heading: "Il controllo è tuo",
        paragraphs: [
          "Da Impostazioni → I tuoi dati puoi esportare il diario (JSON, che si può reimportare, o CSV) e importare un backup.",
          "Disinstallare l'app, o cancellarne i dati o quelli del sito nel browser, elimina il diario locale. Se vuoi conservare lo storico, fai prima un backup.",
          "I file salvati fuori dall'app restano finché non li elimini tu: i backup che hai esportato o condiviso e la copia di sicurezza che RepTile salva prima che un'importazione sostituisca i tuoi dati (nella cartella Documents su Android, in Downloads sul web).",
        ],
      },
      {
        heading: "Permessi",
        paragraphs: [
          'RepTile chiede solo ciò che serve alle sue funzioni: notifiche e "Sveglie e promemoria" per il timer di recupero (anche dopo il riavvio del telefono), vibrazione per il feedback aptico, schermo sempre acceso durante l\'allenamento e accesso ai file per salvare o condividere i backup. L’accesso a Internet serve per i link che apri, i contenuti multimediali degli esercizi sul web e le funzioni facoltative dell’account.',
        ],
      },
      {
        heading: "Modifiche e contatti",
        paragraphs: [
          "Se questa informativa cambia, la nuova versione sarà pubblicata qui con una nuova data.",
          `Per domande sulla privacy o per chiedere l’eliminazione di un account sul servizio RepTile gestito da George Caliment, scrivi a ${PRIVACY_EMAIL}. Per assistenza, scrivi a ${SUPPORT_EMAIL}. Se usi un altro server, contatta il suo gestore. Non inviare password, codici di verifica o file del diario.`,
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

/** A paragraph split into text and links; a URL ends before trailing punctuation. */
export function linkParts(text: string): { text: string; url?: string }[] {
  const parts: { text: string; url?: string }[] = [];
  let rest = text;
  for (;;) {
    const m = /(?:privacy|support)@reedus\.dev|https:\/\/\S*[^\s.,;:!?)]/.exec(
      rest,
    );
    if (m === null) break;
    if (m.index > 0) parts.push({ text: rest.slice(0, m.index) });
    parts.push({
      text: m[0],
      url: m[0].startsWith("https://") ? m[0] : "mailto:" + m[0],
    });
    rest = rest.slice(m.index + m[0].length);
  }
  if (rest !== "") parts.push({ text: rest });
  return parts;
}
