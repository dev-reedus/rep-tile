import { createTransport } from "nodemailer";
import type { MailConfig } from "./config.ts";

export type Challenge = {
  email: string;
  language: "en" | "it";
  purpose: "verify" | "reset";
  token: string;
};
export type SendMail = (message: Challenge) => Promise<void>;

const messages = {
  en: {
    verify: "Verify your RepTile email",
    reset: "Reset your RepTile password",
    body: "Paste this code into RepTile within 15 minutes. If you did not request it, ignore this email. Never share this code.",
  },
  it: {
    verify: "Verifica la tua email per RepTile",
    reset: "Reimposta la password di RepTile",
    body: "Incolla questo codice in RepTile entro 15 minuti. Se non lo hai richiesto, ignora questa email. Non condividere il codice.",
  },
};

function compose(from: string, { email, language, purpose, token }: Challenge) {
  const copy = messages[language];
  return {
    from,
    to: [email],
    subject: copy[purpose],
    text: copy.body + "\n\n" + token,
  };
}

export function createMailer(config: MailConfig): SendMail {
  if (config.provider === "smtp") {
    const { host, port, secure, plaintext, timeout, auth } = config;
    const transport = createTransport({
      host,
      port,
      secure,
      requireTLS: !secure && !plaintext,
      ignoreTLS: plaintext,
      ...(auth ? { auth } : {}),
      connectionTimeout: timeout,
      greetingTimeout: timeout,
      socketTimeout: timeout,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    return async (message) => {
      await transport.sendMail(compose(config.from, message));
    };
  }
  return async (message) => {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        authorization: "Bearer " + config.key,
        "content-type": "application/json",
      },
      body: JSON.stringify(compose(config.from, message)),
    });
    await response.body?.cancel();
    if (!response.ok) throw Error("Email delivery failed");
  };
}
