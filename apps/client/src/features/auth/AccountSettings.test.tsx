// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initI18n } from "../../i18n/i18n.ts";
import en from "../../i18n/en.json";
import { AccountSettings } from "./AccountSettings.tsx";
import { createSession } from "./session.ts";

const copy = en.auth;
const info = (registration = true, invitationRequired = false) =>
  Response.json({
    service: "reptile",
    name: "Home",
    version: "1",
    apiVersion: 1,
    features: {
      accounts: true,
      sync: true,
      accountDeletion: true,
      registration,
      invitationRequired,
    },
  });
const click = async (name: string) =>
  userEvent.click(await screen.findByRole("button", { name }));
beforeEach(async () => {
  await initI18n("en");
});
afterEach(cleanup);

it("hides account controls when disabled", () => {
  const { container } = render(<AccountSettings session={null} />);
  expect(container).toBeEmptyDOMElement();
});
it.each([
  ["register", "verify"],
  ["forgot", "reset"],
] as const)(
  "completes %s with a one-time email code",
  async (start, finish) => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    if (start === "register") send.mockResolvedValueOnce(info());
    send
      .mockResolvedValueOnce(new Response(null, { status: 202 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const origin = "https://api.example.test";
    render(<AccountSettings session={createSession(origin, null, send)} />);
    expect(send).not.toHaveBeenCalled();
    await click(copy.open);
    await click(copy[start]);
    const email = "athlete@example.test";
    await userEvent.type(screen.getByLabelText(copy.email), email);
    await click(copy.send);
    expect(send.mock.calls.at(-1)).toMatchObject([
      origin + "/auth/" + start,
      { body: JSON.stringify({ email, language: "en" }) },
    ]);
    const token = finish === "verify" ? "012345" : "x".repeat(43),
      password = "a long test passphrase";
    const input = await screen.findByLabelText(copy.code);
    if (finish === "verify") {
      expect(input).toHaveAttribute("inputmode", "numeric");
      expect(screen.getByText(/Resend in/)).toBeDisabled();
      const user = userEvent.setup();
      await user.click(input);
      await user.paste(token);
      expect(input).toHaveValue(token);
    } else await userEvent.type(input, token);
    await userEvent.type(screen.getByLabelText(/New password/), password);
    await click(copy[finish]);
    expect(send.mock.calls.at(-1)).toMatchObject([
      origin + "/auth/" + finish,
      {
        body: JSON.stringify(
          finish === "verify"
            ? { token, password, email }
            : { token, password },
        ),
      },
    ]);
    expect(await screen.findByRole("status")).toHaveTextContent(
      finish === "verify" ? copy.created : copy.changed,
    );
    expect(screen.getByLabelText(copy.password)).toHaveValue("");
  },
);
it("offers retry when offline and shows a generic sign-in failure", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockRejectedValueOnce(Error("private"))
    .mockImplementation(() =>
      Promise.resolve(new Response(null, { status: 401 })),
    );
  render(
    <AccountSettings
      session={createSession("https://api.example.test", null, send)}
    />,
  );
  await click(copy.open);
  expect(await screen.findByRole("alert")).toHaveTextContent(copy.unavailable);
  await click(copy.retry);
  await userEvent.type(
    await screen.findByLabelText(copy.email),
    "athlete@example.test",
  );
  await userEvent.type(screen.getByLabelText(copy.password), "wrong");
  await click(copy.login);
  expect(await screen.findByRole("alert")).toHaveTextContent(copy.credentials);
});

it("explains closed registration while keeping sign-in and recovery available", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(info(false));
  render(
    <AccountSettings
      session={createSession("https://api.example.test", null, send)}
    />,
  );
  await click(copy.open);
  await click(copy.register);
  expect(await screen.findByText(copy.registrationClosed)).toBeVisible();
  expect(screen.queryByLabelText(copy.email)).toBeNull();
  await click(copy.back);
  await click(copy.forgot);
  expect(screen.getByLabelText(copy.email)).toBeVisible();
  expect(send).toHaveBeenCalledTimes(2);
});

it("keeps the invitation separate from the emailed code and supports correction", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(info(true, true))
    .mockResolvedValueOnce(
      Response.json({ error: "invitation_required" }, { status: 403 }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 202 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  render(
    <AccountSettings
      session={createSession("https://api.example.test", null, send)}
    />,
  );
  await click(copy.open);
  await click(copy.register);
  const email = "athlete@example.test";
  await userEvent.type(screen.getByLabelText(copy.email), email);
  const field = await screen.findByLabelText(copy.inviteCode);
  await userEvent.type(field, "wrong");
  await click(copy.send);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    copy.invitationRequired,
  );
  const inviteCode = "private-invitation-code";
  await userEvent.clear(field);
  await userEvent.type(field, inviteCode);
  await click(copy.send);
  expect(send.mock.calls.at(-1)?.[1]?.body).toBe(
    JSON.stringify({ email, language: "en", inviteCode }),
  );
  const token = "001234",
    password = "a long test passphrase";
  await userEvent.type(await screen.findByLabelText(copy.code), token);
  await userEvent.type(screen.getByLabelText(/New password/), password);
  await click(copy.verify);
  expect(send.mock.calls.at(-1)?.[1]?.body).toBe(
    JSON.stringify({ token, password, email, inviteCode }),
  );
  expect(await screen.findByText(copy.created)).toBeVisible();
  expect(screen.queryByLabelText(copy.inviteCode)).toBeNull();
});
