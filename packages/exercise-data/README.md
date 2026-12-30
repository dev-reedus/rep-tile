# Exercise library

[RepTile](../../README.md) · [Development](../../CONTRIBUTING.md) · [Media licenses](LICENSES.md) · [Docker deployment](../../infra/README.md)

Run commands from the repository root. Standard builds use the committed catalog and Gym visual media. For licensed MoveKit media, start with the [private import](#optional-movekit-import) and choose a [bundled build](#official-releases) or [hosted deployment](#hosted-movekit-with-the-standard-web-image).

## Regenerate the catalog

The repository includes the catalog, instructions and media generated from a pinned dataset. Regular builds reuse these files. Install `ffmpeg` and `cwebp` before regenerating them.

```sh
pnpm --filter @reptile/exercise-data generate
```

Within `packages/exercise-data`, edit names, merges and muscles in `curation/exercises.json`, and the steps
written for RepTile in `curation/instructions.json`. When
`src/generated/catalog.json` changes, bump `CATALOG_VERSION` in
`src/version.ts` (its test prints the new hash): installed apps update their
library rows once per version. Dataset exercises have permanent IDs derived from media IDs. Hip thrust retains its original RepTile ID.

If a development installation still shows the original 56 exercises, export a diary backup before clearing the app’s data or reinstalling.

## Optional MoveKit import

If you own a [MoveKit license](LICENSES.md), put the original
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

## Official releases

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

## Hosted MoveKit with the standard web image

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
