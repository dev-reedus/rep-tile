import { readFileSync } from "node:fs";
import { createTransport } from "nodemailer";
import type { MailConfig } from "./config.ts";

export type Challenge = {
  email: string;
  language: "en" | "it";
  purpose: "verify" | "reset";
  token: string;
};
export type SendMail = (message: Challenge) => Promise<void>;

const logoId = "logo@reptile";
const logo = readFileSync(
  new URL("../../client/public/icons/icon-192.png", import.meta.url),
);
const filename = "reptile.png";

const messages = {
  en: {
    verify: "Verify your RepTile email",
    reset: "Reset your RepTile password",
    signup:
      "Enter this code in RepTile to finish creating your account. It expires in 10 minutes.",
    recovery:
      "Paste this code into RepTile to choose a new password. It expires in 15 minutes.",
    safety:
      "Never share this code. If you didn’t request it, you can ignore this email.",
  },
  it: {
    verify: "Verifica la tua email per RepTile",
    reset: "Reimposta la password di RepTile",
    signup:
      "Inserisci questo codice in RepTile per completare la registrazione. Scade tra 10 minuti.",
    recovery:
      "Incolla questo codice in RepTile per scegliere una nuova password. Scade tra 15 minuti.",
    safety:
      "Non condividere il codice. Se non lo hai richiesto, puoi ignorare questa email.",
  },
};

function compose(from: string, { email, language, purpose, token }: Challenge) {
  const copy = messages[language];
  const signup = purpose === "verify";
  const instructions = signup ? copy.signup : copy.recovery;
  const subject = copy[purpose];
  const code = token
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  // Inline styles and system fonts keep the code readable with remote content blocked.
  return {
    from: `RepTile <${from}>`,
    to: [email],
    subject,
    text: [instructions, token, copy.safety].join("\n\n"),
    html: `<!doctype html>
<html lang="${language}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;background:#edf2ee;font:16px/1.5 Arial,sans-serif;color:#14251c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;table-layout:fixed;text-align:left;background:#ffffff;border-radius:20px">
<tr><td style="background:#13291e;color:#ffffff;padding:14px 24px;border-radius:20px 20px 0 0">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="cid:${logoId}" width="44" height="44" alt="" style="display:block;border-radius:12px"></td>
<td valign="middle" style="padding-left:12px;color:#ffffff;font-size:22px;font-weight:bold;letter-spacing:-1px">Rep<span style="color:#7bd88f">Tile</span></td>
</tr></table></td></tr>
<tr><td style="padding:26px 24px">
<h1 style="font-size:23px;line-height:1.2;margin:0 0 12px">${subject}</h1>
<p style="margin:0">${instructions}</p>
<div dir="ltr" style="margin:22px 0;padding:16px 8px;text-align:center;border-radius:12px;background:#e1f7e6;color:#105426;font-family:monospace;font-weight:bold;${signup ? "font-size:32px;letter-spacing:5px" : "font-size:16px;word-break:break-all;overflow-wrap:anywhere"}">${code}</div>
<p style="margin:0;color:#526459;font-size:14px">${copy.safety}</p>
</td></tr></table>
</td></tr></table>
</body></html>`,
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
      await transport.sendMail({
        ...compose(config.from, message),
        attachments: [{ filename, content: logo, cid: logoId }],
      });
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
      body: JSON.stringify({
        ...compose(config.from, message),
        attachments: [
          { filename, content: logo.toString("base64"), content_id: logoId },
        ],
      }),
    });
    await response.body?.cancel();
    if (!response.ok)
      throw Object.assign(Error("Email delivery failed"), {
        code: "MAIL_REJECTED",
      });
  };
}
