# Android releases

The Android application ID is `dev.reedus.reptile`. Forks publishing their own app need their own ID, credentials and contact information.

## Prepare a build

1. Set the display version in `apps/client/package.json`, then run `pnpm --filter @reptile/client gen:licenses`. Android reads the same version for its manifest.
2. Increment `versionCode` in `apps/client/android/app/build.gradle` for each new Play upload, including a rebuild with the same display version.
3. Run `pnpm install --frozen-lockfile`, the tests, lint and type checks. Check `/health` and `/server/info` over HTTPS on the chosen API host. Verify account registration policy and mail delivery with test data.
4. Run `REPTILE_ANDROID_API_ORIGIN=https://api.example.com pnpm release:android` with your own origin. Omitting the variable explicitly clears the default endpoint, including values from Vite environment files. Custom servers remain available.
5. Inspect `apps/client/android/app/build/reports/lint-results-release.html`. The unsigned artifact is `apps/client/android/app/build/outputs/bundle/release/app-release.aab`.

## RepTile Play passkeys

For the official app, run `REPTILE_ANDROID_API_ORIGIN=https://reptile-api.reedus.dev pnpm release:android`. The release script sets the relying party ID to `reptile.reedus.dev`. The domain publishes both credential sharing and App Links relations to match Play Console. The Android manifest currently has no intent filters for website links.

On the deployment host, run the matching web and API release together with `REPTILE_WEB_ENABLED=true`, `REPTILE_API_ENABLED=true`, `REPTILE_WEB_HOST=reptile.reedus.dev` and `REPTILE_API_HOST=reptile-api.reedus.dev` in `infra/.env`. Leave `REPTILE_ANDROID_ORIGINS` unset to use all three Play certificates. With these hosts, `./infra/run.sh` includes [the Android overlay](../compose.android.yml). It mounts [assetlinks.json](assetlinks.json) read-only and configures the API with the corresponding signing origins. Forward the public Host header through the reverse proxy. The association URL must return JSON directly over HTTPS without redirects or login.

When Play signing keys change, update both the certificate list and the API origins. Each origin uses the prefix `android:apk-key-hash:` followed by the unpadded base64url encoding of the fingerprint bytes. Run `bash infra/test-compose.sh` to verify they match. After deployment, run the hosted checks below and test adding a passkey, signing out and signing back in with a Play-installed build. Local debug and upload certificates are excluded.

## Sign and validate

Keep the upload keystore outside the checkout. Back it up encrypted and store its password separately. Enroll in [Play App Signing](https://developer.android.com/studio/publish/app-signing.html) when creating the release. Use the same upload key for updates.

For a local JDK signing prompt, set `KEYSTORE` and `ALIAS` to the path and alias of your upload key. Choose a new output filename for each version.

```sh
mkdir -p release-local
jarsigner -keystore "$KEYSTORE" -signedjar release-local/RepTile-signed.aab \
  apps/client/android/app/build/outputs/bundle/release/app-release.aab "$ALIAS"
jarsigner -verify release-local/RepTile-signed.aab
bundletool validate --bundle=release-local/RepTile-signed.aab
```

Check the actual certificate against your upload certificate. Inspect the merged manifest, packaged permissions, native libraries and offline assets. Save the checksum and mapping for this build. Never upload your keystore or password as a release asset.

## Hosted release checks

After deploying the matching web client and API, run `node apps/client/scripts/check-public.mjs` from the repository root with the workspace dependencies installed. This checks the hosted RepTile service without signing in. It reports the registration mode and rejects HTML that returns HTTP 200 but contains the app shell instead of a public page.

Use [Privacy policy](https://reptile.reedus.dev/privacy) and [Account deletion](https://reptile.reedus.dev/delete-account) for the Play listing once both pages pass. Test actual delivery to `support@reedus.dev` and `privacy@reedus.dev` separately. For invitation-only signup, provide testers with the current invitation through a private channel.

The six-digit registration flow requires a client that sends the email address with the code and a server that accepts it. Both need version 0.10.0 or later. The 0.9.1 bundle predates that change. Verify signup with the exact build distributed to testers.

## Closed testing

- Complete the store listing, [health declaration](https://support.google.com/googleplay/android-developer/answer/14738291), Data safety, app access, audience, ads and content rating. Review data flows for the actual deployment, including optional sync, email, backups and custom servers.
- Host the in-app policy and a working [account deletion request](https://support.google.com/googleplay/android-developer/answer/13327111) resource at public URLs. Verify both while signed out. Confirm that support can verify ownership and process requests without asking for passwords or codes.
- Select the closed track, set countries and testers, and upload the signed bundle. Review the pre-launch report and release notes before starting the rollout. Share the opt-in link after the release becomes available.
- On a Play-installed build, test the offline diary, startup after process death, backup and restore, rest notifications, custom server scanning, sync across two devices and account deletion with disposable accounts. Record feedback and follow the [production access requirements](https://support.google.com/googleplay/android-developer/answer/14151465) applicable to the developer account.
