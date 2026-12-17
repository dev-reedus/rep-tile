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

export function resend(apiKey: string, from: string): SendMail {
  return async ({ email, language, purpose, token }) => {
    const copy = messages[language];
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        authorization: "Bearer " + apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: copy[purpose],
        text: copy.body + "\n\n" + token,
      }),
    });
    await response.body?.cancel();
    if (!response.ok) throw Error("Email delivery failed");
  };
}
