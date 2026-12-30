# Developing RepTile

[RepTile](./README.md) · [App guide](apps/client/README.md) · [API development](apps/server/README.md) · [Exercise library](packages/exercise-data/README.md) · [Docker](infra/README.md)

## Run the web app

Use the Node.js version in [.nvmrc](.nvmrc) and pnpm. Run commands from the repository root.

```sh
pnpm install
pnpm dev                            # web app on localhost
pnpm test                           # unit tests
pnpm e2e                            # browser tests (Playwright)
pnpm typecheck && pnpm lint
```

The diary works without a backend. For account and sync development, [start the local API](apps/server/README.md#local-development) and [configure the client](apps/server/README.md#configure-the-default-server).

## Pre-commit checks

`pnpm install` sets up Husky. Before each commit, lint-staged runs ESLint with automatic fixes on staged TypeScript and JavaScript files, then formats them with Prettier. It also formats staged JSON, CSS, Markdown, YAML and HTML files. Fixes are staged automatically. If a check fails, fix the reported errors, stage your changes and retry the commit.

## Pull request checks

[Checks](.github/workflows/checks.yml) runs formatting, lint, type checks, unit tests and PostgreSQL integration tests on branch pushes. When a branch already has a PR to `main` for the same commit, its PR run handles those checks. New commits cancel superseded branch or PR runs.

PRs to `main` also run infrastructure checks. Marking a draft ready for review starts three parallel Playwright jobs for desktop Chromium, mobile Chromium and mobile WebKit. Documentation-only PRs skip browser tests. Pushes to `main` run the fast checks and infrastructure tests without repeating Playwright.

Use **Actions → Checks → Run workflow** for full validation on demand. Version tags run the full suite before publishing images. Manual runs never publish.

For branch protection on `main`, require a pull request and the **verify** status check after the first ready PR has run. This single check requires every planned job to pass. Branch pushes and drafts report **build result** instead.

## Clean generated files

Run `pnpm clean --dry-run` to preview the directories, then `pnpm clean` to remove web and test builds, the Vite cache, Android build output, the project's Gradle cache and Capacitor's copied Android and iOS web assets. Dependencies, signed releases in `release-local/` and the private MoveKit library stay in place.

Before building directly in Android Studio or Xcode again, run `pnpm --filter @reptile/client cap:sync` for the public edition or `pnpm official:native` for the official edition.

Run `pnpm clean:releases --dry-run` to preview older Android binaries. After backing up any builds you need, run `pnpm clean:releases` to keep the two highest Android version codes with both an APK and an AAB. This removes older RepTile APKs, AABs and `universal.apks` archives from `release-local/android/`. Release notes, checksums, mapping files and signing scripts stay in place.

## Phones (Capacitor)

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

## Android Play bundle

Use JDK 21, the Android SDK for API 37 and the committed Gradle wrapper. On macOS, the release script uses Android Studio’s bundled JDK when `JAVA_HOME` is unset.

```sh
REPTILE_ANDROID_API_ORIGIN=https://api.example.com pnpm release:android
```

Omit `REPTILE_ANDROID_API_ORIGIN` to ship without a default server. This command checks the license inventory, builds the native assets, syncs Android, runs release lint and writes an unsigned bundle. See [Android releases](infra/android/README.md) for signing and closed testing.

## Large diary benchmark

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
