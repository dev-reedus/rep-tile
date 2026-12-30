# ![RepTile — Your training. Your progress.](.github/reptile-banner.png)

**[v0.12.1 beta](CHANGELOG.md#0121-beta)** · [Self-host with Docker](#self-hosting-with-docker) · [Privacy policy](PRIVACY.md)

Offline-first strength training log for web, Android and iOS. Self-hostable. The current version stores workouts locally and supports JSON backups. Account sync is optional and off by default.

On first launch, choose **Continue offline** to open your diary immediately. Builds with accounts enabled also offer **Create account** and **Sign in**. Opening the welcome screen or reading the privacy policy makes no account request. Signing in or continuing offline dismisses the screen on this device. Existing installations skip it. The choice stays out of backups.

The web build serves the [privacy policy](PRIVACY.md) at `/privacy` and account deletion instructions at `/delete-account`. Italian versions use `/it/privacy` and `/it/delete-account`. These pages work without JavaScript. If you use your own web server, serve the corresponding `.html` files before falling back to the app. For browser account deletion, enable the same account server used by your mobile clients.

## Training plans

In **Workout → New plan**, name the plan, add existing routines or create new ones, then arrange them in training order. Select a plan to start any routine. Open a routine to edit its exercises. Changes apply everywhere that routine is used. Deleting a plan keeps its routines and past workouts.

Choose a starter under **New routine** or **Browse starter plans** to add an editable copy of Full Body, Upper / Lower, Push / Pull / Legs, 5×5 A/B, PHUL or PHAT. Each copy has its own routines. These simplified templates provide set and rep targets.

## Weight progression

Open **Workout**, select a routine and choose **Weight progression** on a weighted exercise. Set the starting reps, target reps and weight increase. Progression starts off for every exercise.

For example, with three sets of 6–8 reps and an increase of 2.5, completing all three at 100 kg for at least 8 reps each prefills 102.5 kg for 6 reps next time. You can edit the suggestions. If you miss a target, the completed sets carry over without an increase.

RepTile checks the last finished workout for that routine. The first prescribed working or failure sets count. Warm-ups, drop sets and extra sets don’t count. Each weight increases in its logged unit (kg or lb). Tap the progression summary to change the rule or turn it off.

## Warm-up calculator

During a workout, open a weighted exercise’s options and choose **Warm-up calculator**. It starts with the first unfinished working set that has a weight, falling back to the first weighted working set. You can enter a different weight for the calculation without changing the workout.

The calculator targets 40%, 60% and 80% for 8, 5 and 3 reps. Barbell loads use your bar and enabled plates. Other exercises round to 2.5 kg or 5 lb. The preview omits repeated loads and anything at or above the working weight. Adjust reps or uncheck a suggestion, then choose **Add warm-up sets**.

Existing warm-ups are kept. Undo removes only the newly added sets you haven’t completed. Warm-ups have separate rounds in supersets and circuits and don’t count toward records or training volume.

## Supersets and circuits

Choose **Group exercises** on a routine card or in an exercise’s options during a workout. Select two exercises for a superset or three or more for a circuit. Save to see labels such as **A1** and **A2**. Reorder the cards to change the order within each round. Use **Edit group** to add or remove members, or **Ungroup all** to keep the sets and train separately.

A round includes one set from each exercise that still has a set at that position. For example, with three sets of presses and two sets of rows, the third round is presses only. Ticking a set takes you to the next unfinished set. The exercise that completes the round determines the rest time, including the usual warm-up and drop-set rules. Unticking a set in that round cancels its rest.

Workouts started from a routine or copied from History keep their groups. Changing a group during a session leaves the original routine and past workouts unchanged.

## Lock-screen rest countdown

Allow notifications in the native app, complete a set that starts a rest and lock your phone. The countdown follows changes you make in the app. Skipping the rest, unticking the triggering set or ending the workout clears it. The countdown shows no exercise details. The separate **Rest over** alert can still show the exercise name.

- **Android 16 and later** can show the countdown as a Live Update on the lock screen and in the status bar. Allow notifications, **Live Updates** and the **Live rest countdown** channel in RepTile’s system notification settings. The phone controls placement. On older Android versions or when promotion is unavailable, the same silent ongoing notification counts down and expires at the end of the rest. The **Rest timer** channel controls the completion alert separately.
- **iOS 16.2 and later** uses a Live Activity and shows the timer in the Dynamic Island on supported phones. Allow Live Activities for RepTile. If iOS suspends RepTile, the finished activity can stay visible until you reopen the app or dismiss it.
- **Web and earlier iOS versions** keep the countdown in the app.

## Training history

During a workout, open an exercise’s options and choose **Swap exercise**. Completed sets stay with the original exercise. The replacement uses its own previous performance for prefill. The saved routine stays unchanged.

**History** shows one month at a time. Each training day has a coloured dot for every body area trained. Tap a day to see only its workouts.

Open **History → Sets by muscle** to compare muscle groups for a Monday–Sunday week or a calendar month. Training days count each local date once overall and once per muscle trained, including secondary muscles. The map and bars scale to the most trained muscle in the selected period. Each completed set counts once for each primary muscle and half for each secondary muscle. Timed sets count too. Warm-ups and workouts still in progress are excluded. RepTile uses the workout’s saved local date.

After repeating a routine, the workout summary compares volume, completed sets and duration with the previous finished session of that routine. Tap the date to open the earlier workout. The comparison follows the routine even if you rename it.

## Strength trends

On an exercise page, expand **Records by rep count** to see the heaviest load for each exact number of reps and the date you first lifted it. Bodyweight exercises show added load or assistance. Records cover all sessions regardless of the chart period (1M, 3M, 6M, 1Y or All).

Open a weighted exercise to see how your estimated one-rep max is changing. RepTile uses the best estimate from each of the last six qualifying completed workouts, starting once you have three. Only working and failure sets of 1–12 reps qualify. The chart range and metric controls leave this recent trend unchanged.

RepTile fits a straight line through the estimates and divides its slope by their average. Changes within ±0.5% per workout count as steady. For a steady trend, a plateau hint appears if the last four qualifying workouts span at least 21 days and none of the last three beats the first.

## Finding and logging exercises

The library has 711 exercises, based on the [MoveKit](https://movekit.com/) exercise list. The official apps show MoveKit animations. Self-hosted copies have the same exercises with Gym visual animations, so several exercises may share one animation or show a similar variation. A caption identifies each variation. For loosely related clips, review the instructions and muscle map first, then choose **Show related exercise** to watch the other movement.

Tap a demonstration to open it full screen. Pause, drag the timeline or choose 0.25×, 0.5× or 1× speed. Closing the viewer keeps the playback position. In official builds, expand **Common mistakes** under **How to** for additional MoveKit guidance.

In the workout or routine picker, choose **Browse exercise families** to expand related variations. Unclassified exercises appear under **Other exercises**. Typing a search returns to individual results. Exercise pages and **Swap exercise** suggest related variations when available. Each variation keeps its own records, history and progression.

Use the menu beside search to show Favorites, Recent, Frequent or Legacy. Legacy lists retired exercises used in workouts or routines. Equivalent older names are searchable and share progress, records and previous sets with the current exercise. Backups preserve the original IDs. Tap a star in the library or workout picker to save an exercise. Recent and Frequent use finished workouts with at least one completed set of that exercise. Each workout counts once.

For assisted machine pull-ups and dips, enter the amount of assistance as a positive number. History treats it as a deduction. For carries, enter time and optionally weight. Older carry sets recorded in reps keep their original units.

Enter whole seconds for timed sets. Distance exercises also require whole metres. For example, enter 90 seconds and 400 metres for a lap. The summary shows **1:30 · 400 m**. Timed sets count toward the workout and appear in history. Strength records and lifting volume use rep-based sets.

The web app automatically saves exercise thumbnails for offline use in the background. The official web app loads visible images first and fetches the rest in small batches during idle time. It skips background downloads when the browser reports Data Saver or a 2G connection. The first download on self-hosted builds uses eight packs (about 1.5 MB total). If interrupted, the app checks for missing thumbnails at the next launch. Small updates download individual images. Native builds made with `cap:sync` include the images and omit the packs.

**Settings → Storage** shows the allocated diary database size (including the exercise catalog), thumbnail and animation file sizes, and available space when reported. Settings warns below 50 MB of remaining browser quota or 500 MB of free device space. Browser quota is an estimate. Media sizes exclude cache overhead.

On the web, open **Settings → Storage → Exercise animations** to download videos for offline use. Stay on that screen while downloading. If interrupted, start again to fetch only missing files. Clearing animations keeps thumbnails and workouts. Native apps include all videos.

## Importing from Strong or Hevy

Open **Settings → Your data → Import** and choose a UTF-8 workout CSV. RepTile recognizes Strong’s comma and semicolon layouts and Hevy’s workout export. Choose the units if the file leaves them out. Dates without a time zone use the importing device’s local time zone.

Review the workout preview and any invalid rows. Tap an exercise to change the suggested match, search the library and your custom exercises, or skip all its sets. Unmatched exercises appear first. RepTile saves a JSON safety copy before adding workouts. On the web, check that it downloaded before continuing.

Workouts with an existing start time are skipped. Rows with the same start time and exercise name are grouped together. If you skip an exercise or import a workout with invalid rows, importing that workout again won’t fill in the missing sets. Check the preview before importing.

The importer reads the file on this device. Imported sets and notes follow your usual sync settings. Timed sets require positive seconds. Distances are rounded to whole metres. Assisted exercises store assistance as negative load. Hevy superset links are preserved when at least two members are imported. RPE, rest timers and routine templates are omitted.

## Development

Needs Node (see `.nvmrc`) and pnpm.

```sh
pnpm install
pnpm dev                            # web app on localhost
pnpm test                           # unit tests
pnpm e2e                            # browser tests (Playwright)
pnpm typecheck && pnpm lint
```

### Pull request checks

[Checks](.github/workflows/checks.yml) runs formatting, lint, type checks, unit tests and PostgreSQL integration tests on branch pushes. When a branch already has a PR to `main` for the same commit, its PR run handles those checks. New commits cancel superseded branch or PR runs.

PRs to `main` also run infrastructure checks. Marking a draft ready for review starts three parallel Playwright jobs for desktop Chromium, mobile Chromium and mobile WebKit. Documentation-only PRs skip browser tests. Pushes to `main` run the fast checks and infrastructure tests without repeating Playwright.

Use **Actions → Checks → Run workflow** for full validation on demand. Version tags run the full suite before publishing images. Manual runs never publish.

For branch protection on `main`, require a pull request and the **verify** status check after the first ready PR has run. This single check requires every planned job to pass. Branch pushes and drafts report **build result** instead.

### Clean generated files

Run `pnpm clean --dry-run` to preview the directories, then `pnpm clean` to remove web and test builds, the Vite cache, Android build output, the project's Gradle cache and Capacitor's copied Android and iOS web assets. Dependencies, signed releases in `release-local/` and the private MoveKit library stay in place.

Before building directly in Android Studio or Xcode again, run `pnpm --filter @reptile/client cap:sync` for the public edition or `pnpm official:native` for the official edition.

Run `pnpm clean:releases --dry-run` to preview older Android binaries. After backing up any builds you need, run `pnpm clean:releases` to keep the two highest Android version codes with both an APK and an AAB. This removes older RepTile APKs, AABs and `universal.apks` archives from `release-local/android/`. Release notes, checksums, mapping files and signing scripts stay in place.

### Exercise library

The catalog, instructions and media in `packages/exercise-data` are
generated from a pinned dataset and committed; builds never regenerate them.
To regenerate (needs `ffmpeg` and `cwebp`):

```sh
pnpm --filter @reptile/exercise-data generate
```

Edit names, merges and muscles in `curation/exercises.json`, and the steps
written for RepTile in `curation/instructions.json`. When
`src/generated/catalog.json` changes, bump `CATALOG_VERSION` in
`src/version.ts` (its test prints the new hash): installed apps update their
library rows once per version. Dataset exercises have permanent IDs derived from media IDs. Hip thrust retains its original RepTile ID.

Dev installs from before the full catalog still hold the old 56 exercises:
clear the app's data once (or reinstall).

#### Optional MoveKit import

If you own a [MoveKit license](packages/exercise-data/LICENSES.md), put the original
ZIP in `private/movekit/complete-exercise-library.zip` and the separate metadata
download in `private/movekit/metadata/`. Run `pnpm movekit:import`
or `python3 packages/exercise-data/scripts/import-movekit.py` from the repository root.
Both accept an alternative ZIP path. Install Python 3.9+, FFmpeg with libx264,
ffprobe and ImageMagick 7 first.

The importer prepares 320p H.264 clips, WebP posters, a slug-to-file manifest
and English and Italian instructions and common mistakes in `private/movekit/optimized/`. Run the importer again for older packs missing `mistakes.json`. Repeat imports reuse unchanged
assets. Only the current manifest identifies active files. Keep this folder
private. Importing leaves the default catalog and app builds unchanged.

`pnpm dev` shows the self-hosted version. Run `pnpm official:dev` to use the
MoveKit animations, instructions and common mistakes.

#### Official releases

Both editions use the same 711 exercises, IDs, tracking modes and starter
routines. Self-hosted builds have 238 exact Gym visual matches and 473
labelled alternatives. Of those alternatives, 39 loosely related clips require
a tap to view, including swimming and rowing machines. `packages/exercise-data/src/variants.json` lists the
variations. Check a clip by eye before adding one. Earlier exercises remain
available when referenced by workouts or routines. Legacy IDs and instructions remain available for compatibility.
The repository keeps the whole Gym visual library, but builds and thumbnail
packs include only the clips shown.

The following commands require the private import above. They supply MoveKit
demonstrations and instructions for all 711 exercises. Self-hosted builds also
have instructions for all of them: 238 from the original library and 473 written
for RepTile.

| Command                 | Result                                                                                        |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| `pnpm official:web`     | Optional bundled PWA in `apps/client/dist-official/`                                          |
| `pnpm official:native`  | Offline build in `apps/client/dist-official-native/`, copied to Android and iOS via Capacitor |
| `pnpm official:android` | Unsigned Play bundle with the official API and passkey domain                                 |

Official native commands target `https://reptile-api.reedus.dev`. Both editions
use the same native projects. Run the desired edition's sync again before
building from Xcode or Android Studio. Standard `cap:sync` restores the public assets.

#### Hosted MoveKit with the standard web image

This is the recommended deployment for the hosted web app. Use a standard
web release containing the runtime media integration. The account API is
optional. The native apps continue to bundle their own assets.

**Prepare a release on the machine with the licensed pack.** Put the ZIP and
metadata in the paths above and run these commands from the repository root.
The update command includes the import step.

```sh
pnpm movekit:update
pnpm movekit:deploy --dry-run
```

Review `private/movekit/update-report.json`. The first run establishes the
metadata baseline. Subsequent runs compare with the previous successful
preparation, which may differ from the live release. The report lists additions,
removals, changed video sources, instructions, mistakes and metadata fields
(including muscles and catalog tracking), missing public mappings and new
family assignments to review. A failed update clears the deploy candidate.
No diary IDs change. Additions and removals require a coordinated catalog
release, including updated translations, self-hosted mappings and a version
bump. Update the catalog first and rerun preparation. Changes to names,
muscles or tracking also need an app release to reach the picker.

**Deploy from the same machine.** Use SSH and rsync on both machines and
Python 3.9+ on the host. Choose a dedicated directory writable by the SSH
user and readable by the web container. Set the following variables in your
local shell, replacing the example destination.

```sh
export REPTILE_SSH_TARGET=deploy@example.com
export REPTILE_MOVEKIT_DIR=/srv/reptile/movekit
pnpm movekit:deploy
```

Only referenced content-hashed objects and a release manifest are eligible for
transfer. Rsync skips matching files. The receiver checks the files, sizes and
guidance before atomically switching `current.json`. Keep the previous version
ID printed by the command. Old objects and manifests stay on disk for existing
clients and rollback. Monitor storage as the library grows.

**Enable once on the web host.** Set these values in `infra/.env` and run
`infra/run.sh` from the repository root after deploying the first release.

```dotenv
REPTILE_MEDIA_PROVIDER=movekit
REPTILE_MOVEKIT_DIR=/srv/reptile/movekit
REPTILE_OFFICIAL_WEB_DIR=
```

The web container mounts the release directory read-only. Verify the version
with `curl -fsS https://YOUR_HOST/api/v1/exercises/media/manifest`. Keep that
endpoint out of proxy caches. Nginx serves the anonymous read-only JSON API
and supports video ranges. Anyone who can access the site can retrieve the
published files. No directory listing or raw ZIP is served. Keep the pack,
private metadata, review files and built releases out of public images and Git.

For later media or guidance updates, repeat preparation, review and deployment.
No container restart or web build is needed for an unchanged catalog. Clients
check at launch, on reconnect, on return to the tab and every 30 minutes while
visible. Cached media and guidance remain usable offline. The diary and bundled
instructions remain available even if the media API is down.

```sh
pnpm movekit:deploy --rollback PREVIOUS_VERSION_ID
```

For a local rehearsal, use `pnpm movekit:deploy --local /absolute/test/directory`
instead of SSH. Use the same option with rollback. The dry run verifies the
prepared release locally and does not contact the server.

Self-hosters can keep the default `gymvisual` provider. For the older bundled
web deployment, use `pnpm official:web`, transfer only the contents of
`apps/client/dist-official/` to a private versioned directory, and set
`REPTILE_OFFICIAL_WEB_DIR` to its absolute path with the default provider.
Use a matching API release for account exports.

### Pre-commit checks

`pnpm install` sets up Husky. Before each commit, lint-staged runs ESLint with automatic fixes on staged TypeScript and JavaScript files, then formats them with Prettier. It also formats staged JSON, CSS, Markdown, YAML and HTML files. Fixes are staged automatically. If a check fails, fix the reported errors, stage your changes and retry the commit.

### Phones (Capacitor)

```sh
pnpm --filter @reptile/client cap:sync   # build the web app and copy it into android/ and ios/
```

Run `cap:sync` again after any dependency update, before building for iOS:
`ios/App/CapApp-SPM/Package.swift` points at the plugins' exact folders in
pnpm's store (`node_modules/.pnpm/<name>@<version>…`), so a new version
breaks the iOS build until it is regenerated.

`jeep-sqlite` and `sql.js` (the web database) are pinned to exact versions
that are known to work together. Update them together. The pnpm patch for
`jeep-sqlite` keeps the last IndexedDB snapshot intact if a save fails.
Recheck the web loader and run the quota test in `e2e/data.spec.ts` before
changing or removing the patch.

### Android Play bundle

Use JDK 21, the Android SDK for API 37 and the committed Gradle wrapper. On macOS, the release script uses Android Studio’s bundled JDK when `JAVA_HOME` is unset.

```sh
REPTILE_ANDROID_API_ORIGIN=https://api.example.com pnpm release:android
```

Omit `REPTILE_ANDROID_API_ORIGIN` to ship without a default server. This command checks the license inventory, builds the native assets, syncs Android, runs release lint and writes an unsigned bundle. See [Android releases](infra/android/README.md) for signing and closed testing.

### Large diary benchmark

Run the production browser benchmark with synthetic data in isolated profiles.

```sh
pnpm run bench
```

On macOS arm64 with headless Chromium 160.0.8195.19, the median of three
runs with 2,000 workouts and 20,000 sets was 105 ms to open the workout
screen, 14 ms from marking a prefilled set done to IndexedDB completion,
170 ms to show the first history entry, 930 ms to show the exercise chart,
148 ms to export CSV and 117 ms to download JSON. All workouts used the
same exercise. These local measurements include browser automation overhead
and are not phone performance targets.

## Optional M2 API for local development

The Fastify service in `apps/server` exposes `GET /health` and optional account routes. It applies PostgreSQL migrations before listening. The client stores the diary locally. Account requests go to the server selected on the device or configured in the build. Sync requires a separate opt-in.

To run the development stack separately from the web app, create `infra/server/.env` once from [the example](infra/server/.env.example). Set `REPTILE_DB_PASSWORD` to the output of `openssl rand -hex 32`. Keep the same password when reusing the database volume.

```sh
docker compose -f infra/server/compose.yml up --build --wait
curl -fsS http://127.0.0.1:3001/health
docker compose -f infra/server/compose.yml down
```

The API binds to loopback on the host. PostgreSQL stays on the Compose network. Stopping the stack retains the database volume. The health endpoint returns HTTP 200 when the database is ready and 503 when it is unavailable.

For a local Node process, set `DATABASE_URL` to a dedicated PostgreSQL database and run `pnpm dev:server`. The defaults are `HOST=127.0.0.1` and `PORT=3001`. Append new SQL migrations to the list in `apps/server/src/migrate.ts`. Previously applied files are checksum-verified on startup.

Set `TEST_DATABASE_URL` to a separate disposable database to run migration, account and two-device sync integration tests with `pnpm test`. Each test creates and removes its own schema and uses a fake inbox when needed. CI supplies PostgreSQL automatically.

For an API deployment, configure [encrypted PostgreSQL backups and monthly restore tests](infra/backup/README.md). Remote backups are disabled by default. To enable them, configure `infra/backup/.env` on the API host manually or with `./infra/backup/setup-r2.sh`, save the encryption password off-host and run `./infra/run.sh`. The launcher builds the backup image, initializes a new repository or verifies the existing one, then starts the nightly backup and isolated restore services alongside the API. Use `./infra/run.sh --stop` to stop the stack, including backups.

### API operational events

The API writes one JSON object per event to stdout. Routine Fastify access logging stays off. For the standalone stack, inspect recent events with `docker compose -f infra/server/compose.yml logs --no-log-prefix --tail 100 server`.

Schema 1 includes a UTC `time`, server `version`, `level` and `event`. Errors include a fixed `code`. A startup check that detects a changed migration produces an event like this.

```json
{
  "schema": 1,
  "time": "2026-12-30T04:17:21.035Z",
  "version": "0.12.1",
  "level": "error",
  "event": "db.migration.failed",
  "code": "MIGRATION_MISMATCH"
}
```

| Events                                                           | Meaning                                                                                       |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `api.started`, `api.stopped`                                     | Listening or gracefully stopped                                                               |
| `api.config.failed`, `api.startup.failed`, `api.shutdown.failed` | Invalid settings or failed startup or shutdown                                                |
| `db.migration.completed`, `db.migration.failed`                  | Startup schema check and any pending migrations, including a successful check with no changes |
| `db.connection.lost`, `db.cleanup.failed`                        | Idle pool connection failure or failed account or sync cleanup                                |
| `account.request.failed`                                         | Server error in an authentication or account route                                            |
| `sync.push.failed`, `sync.pull.failed`                           | Server error while uploading or downloading changes                                           |
| `mail.delivery.failed`                                           | Asynchronous mail delivery failure                                                            |

The [event writer](apps/server/src/events.ts) maps recognized causes to stable codes and uses `UNKNOWN` otherwise. It excludes exception text, SQL, request data, credentials and diary contents. Consumers should tolerate new events and codes within the same schema. Events can be dropped if stdout is blocked or broken. Reverse proxies, hosting providers and separate database log files have independent settings.

#### Finding a failed request

Authentication, account and sync responses include a fresh server-generated `X-Request-ID`. The server ignores incoming IDs. Registration and password reset return an ID even when no email is sent. A `202` response only confirms acceptance. If delivery fails later, the mail event uses the original ID. Response bodies are unchanged.

Ask for the response ID and approximate time. Avoid collecting headers, screenshots of credentials or diary exports. Replace the sample ID below. For the standalone development stack, substitute `infra/server/compose.yml` for `infra/compose.api.yml`.

```sh
request_id=f24a93df-75be-4fd7-9cce-1b0dfbba5a63
docker compose -f infra/compose.api.yml logs --no-log-prefix --since 1h server |
  grep -F -- "$request_id"
```

Only the first logged failure in each group carries `requestId` and `durationMs`. The duration measures time to the request error or time spent attempting mail delivery. For a missing ID, check events around the reported time for a matching operation and a repeat or overflow summary. A summary cannot identify an individual request. Successful requests and routine denials have no individual log entry.

Five process-local counters track invalid requests (400, 413, 415), unauthorized requests (401), forbidden requests (403), conflicts (409) and rate limits (429). They contain no request or user identifiers, survive error-window resets and start over on process restart. They are internal only.

#### Repeated errors and disk usage

The first recurring error starts a 60-second window in each API process. The API immediately writes the first event for each combination of event name and normalized error code, up to eight combinations. At the end of the window it writes one summary per repeated combination. For example, 500 identical failures produce the first error and a summary with `"repeated": 499`. A single `log.throttled` warning counts occurrences outside those eight groups in `suppressed`. Lifecycle and fatal startup or shutdown messages remain visible.

The deduplication window keeps only counters and fixed identifiers in memory. It clears them on expiry or graceful shutdown. There is no idle timer or periodic log write. A crash or blocked output can lose counts. Silence alone does not confirm recovery.

All supplied Compose services use Docker’s [local logging driver](https://docs.docker.com/engine/logging/drivers/local/). Each container keeps up to three files including the active one, rotating at 10 MB each by default. Change `REPTILE_LOG_MAX_SIZE` and `REPTILE_LOG_MAX_FILES` in the deployment’s Compose environment file to override these values. Recreate containers with the updated Compose configuration to apply changes. Save any needed logs first. The explicit local driver replaces the daemon default for these containers, so check existing log forwarding before rollout.

After startup, `./infra/run.sh` checks the active rotation settings. Run `./infra/check-logs.sh` to repeat the check without starting services, or add `--standalone` for the separate development stack. See the [logging inventory and operator checks](infra/LOGGING.md) for storage, permissions and troubleshooting.

Rotation limits retained container logs by size. It does not enforce deletion after a fixed number of days or limit PostgreSQL data, write-ahead logs or backups.

### Choose a server on Android or iOS

On the welcome screen or under **Settings → Account**, choose **Use a custom server** or **Change server**. Tap **Scan QR code** or enter the HTTPS origin, for example `https://api.example.com`, without a path. Tap **Test connection**, check the displayed address and server name, then **Use this server**. The test contacts that address without credentials. A compatible response does not verify who runs the server. Choose an operator you trust with your credentials and any data you sync.

To share your server address, encode just the API origin as a plain-text QR code. For example, with `qrencode` installed, run `qrencode -t ANSIUTF8 'https://api.example.com'` in a terminal. Keep invitation codes and credentials separate. The app decodes frames on the device and fills in the address for review. Manual entry works without camera access.

Sign out before switching servers. The address stays on the device and is excluded from diary exports. Choose **Restore default server** to test and confirm the build's default, or **Remove custom server** if the build has no default. A failed connection never switches servers.

Signing in does not link a new diary. **Enable sync** is a separate choice. A previously linked diary stays bound to the original server and account even after sign-out. Switching servers preserves local workouts and does not transfer them.

### Configure the default server

With `pnpm dev`, **Settings → Manage account** is visible by default and uses `http://localhost:3001`. You can preview the forms while the API is offline. To hide them during development, set `VITE_API_ORIGIN=` in `apps/client/.env.local`.

Production web builds hide account controls by default. To enable them or override the development origin, configure the API below and put its exact origin, such as `VITE_API_ORIGIN=https://api.example.com`, in `apps/client/.env.local`. Restart Vite or rebuild the client. For Docker, set `REPTILE_API_ORIGIN=https://api.example.com` on the web container at startup. The launcher sets this automatically for combined deployments. For native builds, setting this variable before `pnpm --filter @reptile/client cap:sync` supplies an optional default server. Use a server the device can reach.

Use HTTPS on the same site for the web app and API. Set the server's `WEB_ORIGIN` to the client origin. HTTP localhost can work for Chromium development, but WebKit rejects the secure cookie there. The app checks cookie persistence at sign-in.

Open **Settings → Manage account** to register, verify your address, sign in, reset a password or sign out. Account actions require connectivity. The diary works offline. Sessions are separate from diary backups. The client keeps access tokens in memory and stores refresh credentials in a browser HttpOnly cookie, iOS Keychain or Android Keystore-backed storage.

### Passkeys

After signing in with your password, open **Settings → Manage account → Passkeys → Add a passkey**. Give it a name, confirm your current password and follow the device prompt. Next time, choose **Sign in with a passkey** and pick your account. Email and password sign-in stays available.

You can rename a passkey or confirm your password to remove it. Removal blocks future sign-ins with that credential. Existing sessions stay active. Resetting your password revokes all sessions and all registered passkeys. Your credential manager may still list removed keys. Diary backups and sync exclude passkeys.

Upgrade the API first. The server applies migration 006 at startup. Web passkeys use the exact hostname of `WEB_ORIGIN` as the relying party ID. Use a stable HTTPS domain such as `https://app.example.com`. Chromium development on `http://localhost` also works. The controls appear when both the server and client support the domain.

#### Signed Android and iOS builds

Native passkeys are opt-in per build. Set `VITE_API_ORIGIN=https://api.example.com` and `VITE_PASSKEY_RP_ID=app.example.com` in `apps/client/.env.local` before running `pnpm --filter @reptile/client cap:sync`. The app uses passkeys only with that API and relying party. Other servers selected on the device use password sign-in. For a native-only API, keep `WEB_ORIGIN=native-only` and set `REPTILE_PASSKEY_ORIGIN=https://app.example.com` on the server.

Serve the association files below as JSON over HTTPS without redirects on the relying party domain. Replace the examples with the identifiers and signing information for your build.

- **Android** — Publish [Digital Asset Links](https://developer.android.com/identity/credential-manager/prerequisites) at `/.well-known/assetlinks.json`. Use the app signing certificate from Play App Signing for Play installations. Set the API variable `REPTILE_ANDROID_ORIGINS` to `android:apk-key-hash:` followed by the unpadded base64url encoding of the same 32 SHA-256 fingerprint bytes. Separate multiple trusted origins with commas. Restart the API after changing the value.

```json
[
  {
    "relation": ["delegate_permission/common.get_login_creds"],
    "target": {
      "namespace": "android_app",
      "package_name": "dev.reedus.reptile",
      "sha256_cert_fingerprints": ["YOUR_COLON_SEPARATED_SHA256_FINGERPRINT"]
    }
  }
]
```

- **iOS** — Enable [Associated Domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains) for the App ID and provisioning profile. On the App target, set the Xcode build settings `REPTILE_PASSKEY_ENTITLEMENTS=App/Passkeys.entitlements` and `REPTILE_PASSKEY_RP_ID=app.example.com`. If you already use custom entitlements, merge the webcredentials entry into that file. Publish `/.well-known/apple-app-site-association` with your application identifier.

```json
{
  "webcredentials": { "apps": ["TEAMID.dev.reedus.reptile"] }
}
```

### Sync across devices

Update the sync server and all connected clients before enabling weight progression. Older versions can discard the rule when saving a routine. JSON backups now use format 4 and the app can still import formats 1–3.

Make a JSON backup first. On each device, sign in to the same account and choose **Settings → Manage account → Enable sync**. This links that diary to one account and server. The first sync merges existing rows from both sides. A different account cannot upload that diary. The server operator can read the synced data, including notes and deleted records.

Use **Sync now** to check for changes. Automatic sync runs at startup, on return to the app, when connectivity returns, after a workout and every five minutes while the app is visible and online. While a workout is open, sync waits until you finish or discard it. If a request fails, edits stay queued for the next attempt. **Pause** and sign-out stop automatic sync. Re-enable sync to resume.

The server resolves conflicting edits per row, using edit age relative to server receipt for concurrent changes. It clears deleted content after 90 days, keeping the identifiers and deletion times needed by offline devices. Exercises and routines still used by visible entries keep their details. Keep independent backups, as sync also propagates edits and deletions.

### Export, sign out or delete an account

In **Settings → Manage account**, choose **Export server data (JSON)** to download the diary already synced to the server. You can import the file with the same Merge and Replace options as a local backup. If a workout is still uploading, finish syncing first. Use **Back up now** to include local changes.

**Sign out** ends this device’s session. **Delete account** requires your current password and permanently removes the account, sessions and synced data from the server. Local diaries on other devices and independent backups remain.

Both options keep the local diary by default. To erase it, select **Also remove the diary from this device** before confirming. This removes settings, unsynced changes and any active workout. The app restarts with a fresh diary. The option is unavailable if another account owns the local diary.

### Server discovery

`GET /server/info` publishes server metadata without authentication. Set `REPTILE_SERVER_NAME` in the server environment to customize the display name (default `RepTile`, up to 80 characters). This name is public. Verify the HTTPS address independently before trusting a server with credentials or a diary.

```json
{
  "service": "reptile",
  "name": "RepTile",
  "version": "0.12.1",
  "apiVersion": 1,
  "features": {
    "accounts": true,
    "registration": true,
    "invitationRequired": false,
    "passkeys": { "rp": "app.example.com", "android": false },
    "sync": true,
    "accountDeletion": true
  }
}
```

The server package supplies `version`. Compatibility depends on `apiVersion` and supported features. A server with accounts disabled reports all feature flags as false. Use `GET /health` to check database availability separately.

Upgrade the server before updating native clients. Android and iOS check for API version 1, accounts, sync and account deletion before sending credentials. Discovery sends no tokens, cookies or diary data and refuses redirects. If the check fails, the app keeps the local diary and saved session. Browser deployments continue using their configured origin.

### Registration policy

Set `REPTILE_REGISTRATION` in the API environment (`infra/.env` for the self-hosted stack or `infra/server/.env` for the standalone API). Restart the API with the updated environment. If you use the launcher, rerun `infra/run.sh`.

| Value            | Who can register                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------- |
| `open` (default) | Anyone who can verify their email address.                                                                    |
| `invite`         | Anyone with the shared invitation code who can verify their email address.                                    |
| `closed`         | No new accounts, including pending verifications. Existing users can still sign in, reset passwords and sync. |

For a private server, set `REPTILE_REGISTRATION=invite`. Generate a code with `openssl rand -hex 24` and set `REPTILE_INVITE_CODE` to that value. Use 16–128 letters, digits, underscores or hyphens. Keep it out of client builds and source control. Share it privately with people you invite. The code is reusable until you change it and restart the API. Clear it before switching to `open`.

The app checks the policy when you open **Create account**. In invite mode, enter the invitation code from the operator and the separate one-time verification code sent by email. Both `POST /auth/register` and `POST /auth/verify` require the current `inviteCode` in their JSON bodies. A policy change applies even if the email has already been sent. Closed registration returns HTTP 403 with `registration_closed`. Missing or incorrect invitations return HTTP 403 with `invitation_required`.

### Optional account API

For the standalone API, leave the origin and mail settings unset to disable accounts. To enable them, set `WEB_ORIGIN` to the exact web origin without a trailing slash and configure [email delivery](#email-delivery). The self-hosting launcher sets the web origin or native-only mode for you.

| Endpoint                                | JSON body                                        | Result                                                                                                    |
| --------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `POST /auth/register` or `/auth/forgot` | `email`, optional `language` (en or it)          | 202 for a valid request. Single-use codes expire in 10 minutes for signup or 15 minutes for reset.        |
| `POST /auth/verify`                     | `email`, `token`, `password` (15+ characters)    | 204 on signup. Six digits, five attempts per code. Wait 60 seconds to resend.                             |
| `POST /auth/reset`                      | `token`, `password` (at least 15 characters)     | 204 after changing the password and revoking sessions and passkeys.                                       |
| `POST /auth/login`                      | `email`, `password`                              | An access token valid for 10 minutes and a device session lasting up to 30 days.                          |
| `POST /auth/refresh` or `/auth/logout`  | `{}` on web, `refreshToken` on native            | Rotate the session credentials or end this session.                                                       |
| `POST /auth/passkeys/login/options`     | Empty JSON object                                | Issue a three-minute, single-use challenge for discoverable sign-in.                                      |
| `POST /auth/passkeys/login`             | `challenge`, `credential`                        | Verify user presence, user verification, domain, signature, account and counter. Issue the usual session. |
| `GET /auth/passkeys`                    | Bearer token                                     | List passkey IDs, labels and creation dates.                                                              |
| `POST /auth/passkeys/add/options`       | Bearer token and current `password`              | Issue registration options tied to this session.                                                          |
| `POST /auth/passkeys/add`               | Bearer token, `challenge`, `label`, `credential` | Register a verified credential.                                                                           |
| `POST /auth/passkeys/rename`            | Bearer token, `id`, `label`                      | Rename a passkey.                                                                                         |
| `POST /auth/passkeys/remove`            | Bearer token, `id`, current `password`           | Revoke a passkey.                                                                                         |
| `GET /auth/me`                          | Send `Authorization: Bearer <accessToken>`       | The account ID and email.                                                                                 |
| `GET /account/export`                   | Bearer token                                     | Download a format 4 JSON backup. A 409 means the server is missing referenced rows.                       |
| `POST /account/delete`                  | Bearer token and current `password`              | Delete the authenticated account and revoke all sessions.                                                 |

Web POSTs require the configured Origin. Serve the app and API over HTTPS on the same site and include credentials for the secure HttpOnly refresh cookie. Native apps send `X-Reptile-Client: native` and receive the refresh token in JSON for secure storage. Serialize refresh requests across tabs. Reusing an old refresh token revokes that device session.

Sync uses the same bearer token. `POST /sync/push` accepts up to 50 row changes per request (1 MiB body limit) with the last cursor and the device time. `GET /sync/pull?since=0` starts a paginated pull. Continue with the returned cursor while `more` is true. Both endpoints require the account service.

Email delivery is best effort. A 202 response acknowledges the request without revealing account status or guaranteeing delivery. Wait a minute before requesting another code.

### Client addresses and rate limits

By default, the API groups requests by the direct connection address and ignores client-IP headers. This applies to both web and native apps. The rate limiter keeps quotas in process memory, grouping IPv4 clients by address and IPv6 clients by /64. Restarts reset the counters. Separate API replicas have independent counters.

When a reverse proxy connects to the API, all users behind it can share one quota. To separate them, configure **both** settings on the API host in `infra/.env` or `infra/server/.env`. Leave both blank unless the last proxy has a dedicated, stable peer address and replaces the selected header with a single verified client IP. The example uses a documentation address.

```dotenv
REPTILE_TRUSTED_PROXIES=192.0.2.10
REPTILE_CLIENT_IP_HEADER=X-Real-IP
```

| Ingress                               | Operator checks                                                                                                                                                                                                                                                                                                |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Direct connection                     | Leave both settings blank.                                                                                                                                                                                                                                                                                     |
| Reverse proxy                         | List the exact socket peer addresses seen by the API, separated by commas. Select `X-Real-IP` or `X-Forwarded-For` only if the proxy overwrites it with one address. Header chains are ignored.                                                                                                                |
| Cloudflare Tunnel                     | Use `CF-Connecting-IP` only when the immediate peer is a dedicated connector or controlled proxy and every path through it enforces [Cloudflare's client address semantics](https://developers.cloudflare.com/fundamentals/reference/http-headers/#cf-connecting-ip). Review Workers and any alternate routes. |
| Docker bridge or shared proxy network | Network membership alone grants no trust. If other clients can appear as the same gateway address, leave trust off until the proxy has an isolated path. Check address assignments after container recreation.                                                                                                 |

The API accepts literal IPv4 and IPv6 peers only. Partial configuration, hostnames, wildcards, CIDR ranges and unspecified addresses stop startup. Missing, invalid or multi-address headers fall back to the socket peer. Only rate limiting uses the selected address. It never sets the request origin, host, protocol or account identity. The API event writer omits addresses.

**Rollout.** Recreate the API with the chosen settings in staging. Confirm two controlled clients from distinct networks receive independent remaining quotas on the same limited route. Check that the normal app sign-in and sync flows still work. If the network path changes, clear both settings and recreate the API until you can verify the new peer.

### Email delivery

Choose one provider on the server in `infra/.env` (or `infra/server/.env` for the standalone API). Verification and password reset messages use the same provider. Keep all mail credentials out of client builds and source control. Restart the API with the updated environment.

The hosted RepTile service uses `MAIL_FROM=noreply@reedus.dev`. Self-hosted deployments should use a sender on their own verified domain.

**Resend** remains the default. Existing configurations with `MAIL_FROM` and `RESEND_API_KEY` continue working without changes.

**SMTP** requires a relay that accepts mail from your sender address. Replace the Resend settings with the following example and use your provider's values.

```dotenv
MAIL_PROVIDER=smtp
MAIL_FROM=accounts@example.com
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-username
SMTP_PASSWORD='your-smtp-password'
SMTP_TIMEOUT_MS=10000
```

With `SMTP_SECURE=false`, the server requires STARTTLS before sending credentials or mail. For implicit TLS set `SMTP_SECURE=true`. The default port is 587 for STARTTLS and 465 for implicit TLS. The timeout applies to connection, greeting and socket inactivity. Set it between 1000 and 120000 milliseconds. Leave both credentials unset for a trusted relay that accepts unauthenticated mail.

For local testing with an isolated Mailpit relay, use the relay's reachable hostname, port 1025, `SMTP_SECURE=false` and `SMTP_ALLOW_PLAINTEXT=true`. Omit both credentials. This sends verification codes unencrypted, so use only test accounts. In Docker, `localhost` points to the API container itself.

Test delivery by registering a test account or requesting a password reset for an existing account. Check the inbox and the API logs. Delivery failures never trigger a fallback to a different provider.

## Self-hosting with Docker

> **Exercise animations:** self-hosted builds use the exercise list from MoveKit, but not its paid animations. They show the closest Gym visual animation instead, so some are repeated or show a similar variation. If you own a MoveKit license, you can [import your own copy](#optional-movekit-import).

Run RepTile on a server with Docker and a current Compose plugin. The default installation serves the web app on port 8092. Diaries stay on each device. You can add accounts and sync later.

```sh
git clone https://github.com/dev-reedus/rep-tile.git
cd rep-tile
docker compose -f infra/docker-compose.yml up -d --build --wait
```

Open `http://localhost:8092` on the host. For access from other devices, serve the app over HTTPS for offline use and installation. Browser storage belongs to the site's origin. Before changing the scheme, hostname or port, export a diary backup and import it at the new address.

### Configuration and updates

Copy [infra/.env.example](infra/.env.example) to `infra/.env` if you need custom settings. Preserve any existing file. Set `REPTILE_PORT` to change the published web port. To limit it to the host, use a loopback binding such as `127.0.0.1:8092`.

With Bash, the launcher selects the Compose files from your settings and waits for health checks.

```sh
infra/run.sh             # build the current checkout
infra/run.sh --pull      # fast-forward before building
infra/run.sh 3000        # remember a different web port
```

Existing Raspberry Pi installations can keep using `infra/web/run-on-pi.sh`. It defaults to `--pull` and accepts `--no-pull`. For web-only deployment over SSH, `infra/web/deploy.sh user@host` builds locally for the remote Docker platform and transfers the image. Use a separate deployment directory for this workflow.

### Prebuilt Docker images

Leave `REPTILE_IMAGE_TAG` empty to keep building from source. Once a release is published, use its matching `infra/` folder and set the exact tag in `infra/.env`. For example, for a release named `v1.2.3` you would set

```dotenv
REPTILE_IMAGE_TAG=v1.2.3
```

Run `infra/run.sh`. The launcher pulls missing images for Linux AMD64 or ARM64 and skips compilation. It selects only the services you enabled, so a backend-only installation needs no web image. Keep the same deployment directory, Compose project name and database credentials when switching. The launcher builds the optional backup image locally when configured, even with prebuilt web and API images.

The default packages are `ghcr.io/dev-reedus/rep-tile/web` and `ghcr.io/dev-reedus/rep-tile/server`. Set `REPTILE_IMAGE_PREFIX` to a fork or mirror's registry path without the service name or trailing slash. To upgrade, back up your data, update the deployment files and change the pinned tag. The launcher's `--pull` option updates the Git checkout only.

#### Publishing a release

Pushing a Git tag in the form `vMAJOR.MINOR.PATCH` triggers the release jobs in [Checks](.github/workflows/checks.yml). After the normal checks pass, native Linux runners build and smoke-test both images and push architecture-specific tags to GHCR under the repository path. The final job combines them under the version tag. Use a fresh version for each release. After the first publish, check package visibility and enable public access for both packages if anonymous pulls are intended.

### Optional accounts and sync

The API uses PostgreSQL and [Resend or SMTP](#email-delivery). The examples below use Resend. Use a verified sender and a unique database password generated with `openssl rand -hex 32`. Keep the password with the database volume and restrict access to `infra/.env`.

#### Backend only

To run Fastify and PostgreSQL for native clients, set these values in `infra/.env` and run `infra/run.sh` from the checkout root.

```dotenv
REPTILE_WEB_ENABLED=false
REPTILE_API_ENABLED=true
REPTILE_DB_PASSWORD=
RESEND_API_KEY=
MAIL_FROM=
```

This builds the server without a web image or exercise media. Neither hostname setting is required. Serve the API over HTTPS through your reverse proxy. The launcher stops an existing web service in this Compose project after the backend passes its health checks.

In this mode, the API uses `WEB_ORIGIN=native-only` and rejects browser cookie authentication. In the installed Android or iOS app, [choose your server](#choose-a-server-on-android-or-ios) using its public HTTPS address.

#### Web and backend together

Use two HTTPS hostnames on the same site. Set these values in `infra/.env`.

```dotenv
REPTILE_WEB_ENABLED=true
REPTILE_API_ENABLED=true
REPTILE_WEB_HOST=app.example.com
REPTILE_API_HOST=api.example.com
REPTILE_DB_PASSWORD=
RESEND_API_KEY=
MAIL_FROM=
```

Run `infra/run.sh` after changing settings. The web container adds the public API origin at startup. Accept any pending app update in installed browsers to refresh the offline copy. Configure TLS and routing in your own reverse proxy, and disable caching for the API.

#### Reverse proxy targets

Use the API column alone for backend-only deployments.

| Proxy location             | Web target         | API target         |
| -------------------------- | ------------------ | ------------------ |
| On the host                | `127.0.0.1:8092`   | `127.0.0.1:3001`   |
| On a shared Docker network | `reptile-web:8080` | `reptile-api:3001` |

By default, the API binds to loopback on `REPTILE_API_PORT` (3001). Set `REPTILE_PROXY_NETWORK` to an existing Docker network name to enable the container aliases and remove the API host port. When enabled, the web client keeps its published port in either mode. PostgreSQL uses an internal network and a persistent volume.

Check `/health` on the API host and `/healthz` on the web host if enabled. Verify email delivery and [configure backups](infra/backup/README.md) before rollout.

### Managing the stack directly

From `infra/`, select the Compose files explicitly when working without the launcher. The launcher reads `REPTILE_WEB_ENABLED`, `REPTILE_API_ENABLED` and `REPTILE_PROXY_NETWORK` to choose these files.

```sh
# Backend only
docker compose -f compose.api.yml up -d --build --wait

# Web, API and database
docker compose -f compose.api.yml -f compose.web.yml up -d --build --wait

# Same stack with a shared Docker network
docker compose -f compose.api.yml -f compose.web.yml -f compose.network.yml up -d --build --wait
```

For a backend-only deployment with a shared network, add `-f compose.network.yml` to the backend-only command. For a stack with backups, append `-f backup/compose.yml` to include the scheduler and restore helper. Use the same files with `ps`, `logs` or `down`. To switch back to web only, stop the full stack with `down`, keep the database volume by omitting `-v`, set `REPTILE_WEB_ENABLED=true` and `REPTILE_API_ENABLED=false`, and run `infra/run.sh`.

### Account administration over SSH

Run these commands from the checkout root on the API host, using the same Docker context and Compose project as the deployment. The CLI runs inside the API container for status and the PostgreSQL container for account commands. It exposes no HTTP routes and needs Docker access. For the separate development stack in `infra/server`, put `--standalone` before the command.

| Command                        | Result                                                                              |
| ------------------------------ | ----------------------------------------------------------------------------------- |
| `./infra/admin.sh status`      | API version, uptime, readiness, database pool, cleanup, response totals and latency |
| `./infra/admin.sh stats`       | Account, verification, session and sync totals                                      |
| `./infra/admin.sh users`       | Newest accounts first, 50 per page. Use `users 2` for the next page.                |
| `./infra/admin.sh user`        | Prompt for an email and show account metadata, session count and last sync write    |
| `./infra/admin.sh delete-user` | Prompt for an email, show the matching account and require explicit confirmation    |

Run `./infra/admin.sh status` over SSH after deploying a compatible API image. It samples busy and waiting database connections before running the same read-only schema check as `/health`. A failed check still prints the available metrics and returns a nonzero exit code. If the API container is stopped or the private socket is unavailable, the command fails without a report. Last cleanup shows the outcome and UTC completion time of the most recent startup or hourly cleanup.

The API keeps fixed counters in memory from process start. Restarting resets them. Completed HTTP responses except `/health` contribute to the total and latency percentages, including errors and rate-limited responses. The summary retains no request content or client identifiers and writes no periodic snapshots. The Docker image enables a Linux abstract Unix socket inside the API network namespace. Keep that namespace private to the API container.

Both single-account commands accept an address as the last argument. Omit it to keep the address out of shell history. Keep terminal output private. Session counts include unexpired sessions on devices that may be offline. Sync row counts include retained deletion records.

For requests sent to `privacy@reedus.dev`, first verify that the account belongs to the requester and is on your server. Send a fresh confirmation request to the registered address and wait for an explicit reply. Never ask for a password, verification code or diary file. Explain that deletion is permanent and offer the user time to export their data.

Run `./infra/admin.sh delete-user`, check the account and deployment, then type the exact confirmation shown. Any other answer cancels. The database checks the original account ID and email again before deleting the account, sessions, reset codes, synced diary and sync receipts in one operation. Local diaries and exported files stay on users’ devices. Encrypted [backups](infra/backup/README.md) expire separately. Confirm completion with the requester only after the command reports success.

## License

The code is MIT, see [LICENSE](LICENSE).

The logo is based on a concept by [jabrele](https://jabrele.artstation.com/).

The exercise media in `packages/exercise-data/media/` (and its copies in
built apps) is not MIT:

> Exercise media (images & GIFs) is © Gym visual and redistributed here with permission, at 180×180 resolution. Keep the © Gym visual — https://gymvisual.com/ attribution intact. Reuse is governed by Gym visual's Terms & Conditions; obtain your own license there before reusing the media.

Both editions include adapted [MoveKit](https://movekit.com/) exercise metadata
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) for compatibility.
The default exercise names, muscles and instructions derive from
[exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) (MIT,
© 2026 Hasan Emir Yıldırım). Third-party notices: [LICENSES.md](packages/exercise-data/LICENSES.md) and
Settings → About → Open-source licenses in the app. Privacy: [PRIVACY.md](PRIVACY.md).
