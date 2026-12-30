import { afterEach, expect, it, vi } from "vitest";
import { parseConfig } from "./config.ts";
import { createMailer, type Challenge } from "./mail.ts";

const smtp = vi.hoisted(() => ({ transport: vi.fn(), send: vi.fn() }));
vi.mock("nodemailer", () => ({
  createTransport: (options: unknown) => {
    smtp.transport(options);
    return { sendMail: smtp.send };
  },
}));
const base = {
  DATABASE_URL: "postgres://localhost/reptile",
  WEB_ORIGIN: "native-only",
  MAIL_FROM: "sender@example.test",
};
const relay = { MAIL_PROVIDER: "smtp", SMTP_HOST: "smtp.example.test" };
const message: Challenge = {
  language: "it",
  purpose: "reset",
  token: "test-only",
  email: "user@example.test",
};
function mail(settings: NodeJS.ProcessEnv) {
  const auth = parseConfig({ ...base, ...settings }).auth;
  if (!auth) throw Error("Accounts should be enabled");
  return createMailer(auth.mail);
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("keeps the existing Resend configuration and shares templates with SMTP", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", send);
  await mail({ RESEND_API_KEY: "secret" })(message);
  expect(send.mock.calls[0]?.[0]).toBe("https://api.resend.com/emails");
  expect(send.mock.calls[0]?.[1]?.headers).toMatchObject({
    authorization: "Bearer secret",
  });
  await mail({ ...relay, SMTP_USER: "user", SMTP_PASSWORD: "password" })(
    message,
  );
  expect(smtp.transport).toHaveBeenCalledWith(
    expect.objectContaining({
      host: relay.SMTP_HOST,
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: "user", pass: "password" },
    }),
  );
  expect(smtp.send.mock.calls[0]?.[0]).toMatchObject({
    from: `RepTile <${base.MAIL_FROM}>`,
    to: [message.email],
    subject: "Reimposta la password di RepTile",
    text: expect.stringContaining(message.token) as string,
    html: expect.stringContaining("15 minuti") as string,
  });
  const { attachments, ...shared } = smtp.send.mock.calls[0]?.[0] as {
    attachments: [{ filename: string; content: Buffer; cid: string }];
    html: string;
  };
  const [logo] = attachments;
  expect(shared.html).toContain(`src="cid:${logo.cid}"`);
  expect(logo.content.toString("base64")).toMatch(/^iVBORw0KGgo/);
  expect(send.mock.calls[0]?.[1]?.body).toBe(
    JSON.stringify({
      ...shared,
      attachments: [
        {
          filename: logo.filename,
          content: logo.content.toString("base64"),
          content_id: logo.cid,
        },
      ],
    }),
  );
  expect(send).toHaveBeenCalledTimes(1);
});

it("supports implicit TLS with a custom timeout and unauthenticated relays", async () => {
  await mail({ ...relay, SMTP_SECURE: "true", SMTP_TIMEOUT_MS: "8000" })({
    ...message,
    language: "en",
    purpose: "verify",
    token: "012345",
  });
  expect(smtp.transport).toHaveBeenCalledWith(
    expect.objectContaining({
      secure: true,
      port: 465,
      requireTLS: false,
      connectionTimeout: 8000,
      socketTimeout: 8000,
    }),
  );
  expect(smtp.send.mock.calls[0]?.[0]).toMatchObject({
    subject: "Verify your RepTile email",
    text: expect.stringMatching(/10 minutes[\s\S]*012345/) as string,
    html: expect.stringMatching(/10 minutes[\s\S]*>012345</) as string,
  });
  mail({ ...relay, SMTP_PORT: "1025", SMTP_ALLOW_PLAINTEXT: "true" });
  expect(smtp.transport.mock.calls[1]?.[0]).toMatchObject({
    port: 1025,
    ignoreTLS: true,
    requireTLS: false,
  });
  expect(smtp.transport.mock.calls[1]?.[0]).not.toHaveProperty("auth");
});

it("rejects incomplete or insecure configuration without exposing credentials", () => {
  for (const settings of [
    { MAIL_PROVIDER: "unknown" },
    { MAIL_PROVIDER: "smtp" },
    { ...relay, SMTP_PORT: "0" },
    { ...relay, SMTP_SECURE: "maybe" },
    { ...relay, SMTP_TIMEOUT_MS: "-1" },
    { ...relay, SMTP_USER: "user" },
    { ...relay, SMTP_PASSWORD: "hidden-password" },
    { ...relay, SMTP_SECURE: "true", SMTP_ALLOW_PLAINTEXT: "true" },
    {
      ...relay,
      SMTP_USER: "user",
      SMTP_PASSWORD: "hidden-password",
      SMTP_ALLOW_PLAINTEXT: "true",
    },
  ])
    expect(() => mail(settings)).toThrow(
      /^(?!.*hidden-password).*(MAIL_PROVIDER|SMTP_)/,
    );
});

it("classifies rejected delivery without copying the provider response", async () => {
  vi.stubGlobal("fetch", () =>
    Promise.resolve(new Response("private email", { status: 403 })),
  );
  await expect(
    mail({ RESEND_API_KEY: "secret" })(message),
  ).rejects.toMatchObject({
    code: "MAIL_REJECTED",
    message: "Email delivery failed",
  });
});
