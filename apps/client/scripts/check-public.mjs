/* global fetch, AbortSignal, URL, console, process */
// Signed-out checks for the hosted Play release. No test accounts or email required.
import assert from "node:assert/strict";
import assetLinks from "../../../infra/android/assetlinks.json" with { type: "json" };
import {
  API_VERSION,
  ServerInfo,
} from "../../../packages/shared/src/serverInfo.ts";
import {
  PRIVACY,
  PRIVACY_EMAIL,
  SUPPORT_EMAIL,
} from "../src/features/about/privacy.ts";

const api = "https://reptile-api.reedus.dev";
const web = "https://reptile.reedus.dev";

async function check(url, validate) {
  try {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(response.status, 200, "HTTP " + response.status);
    const detail = await validate(response);
    console.log("PASS", url, detail ?? "");
  } catch (error) {
    console.error("FAIL", url, error.cause?.message ?? error.message);
    process.exitCode = 1;
  }
}

await check(api + "/health", async (response) => {
  assert.equal((await response.json()).status, "ok");
});
await check(api + "/server/info", async (response) => {
  const { features, apiVersion, version } = ServerInfo.parse(
    await response.json(),
  );
  assert.equal(apiVersion, API_VERSION);
  assert.deepEqual(
    features.passkeys,
    { rp: new URL(web).hostname, android: true },
    "Android passkeys unavailable for the web domain",
  );
  for (const name of ["accounts", "registration", "sync", "accountDeletion"])
    assert.ok(features[name], name + " disabled");
  return (
    version +
    (features.invitationRequired
      ? " (invitation required)"
      : " (open registration)")
  );
});
await check(web + "/.well-known/assetlinks.json", async (response) => {
  assert.match(
    response.headers.get("content-type") ?? "",
    /^application\/json(?:;|$)/i,
  );
  assert.deepEqual(
    await response.json(),
    assetLinks,
    "Unexpected Play signing certificates or credential association",
  );
});
for (const language of ["en", "it"]) {
  const prefix = language === "en" ? "" : "/it";
  for (const page of ["privacy", "delete-account"]) {
    await check(web + prefix + "/" + page, async (response) => {
      assert.match(response.headers.get("content-type") ?? "", /^text\/html/i);
      const html = await response.text();
      assert.ok(
        html.includes("<h1>") && !html.includes('id="root"'),
        "Expected a standalone page, received the app shell or an interstitial",
      );
      assert.ok(
        html.includes(`<html lang="${language}"`),
        "Unexpected language",
      );
      for (const address of [PRIVACY_EMAIL, SUPPORT_EMAIL])
        assert.ok(
          html.includes(`href="mailto:${address}`),
          "Missing contact link for " + address,
        );
      if (page === "privacy") {
        assert.ok(
          html.includes(PRIVACY[language].title),
          "Missing policy heading",
        );
        assert.ok(html.includes(PRIVACY.updated), "Outdated privacy policy");
        assert.ok(
          html.includes(`href="${prefix}/delete-account"`),
          "Missing deletion link",
        );
      } else {
        assert.ok(
          html.includes('href="/settings"'),
          "Missing account settings link",
        );
      }
    });
  }
}
