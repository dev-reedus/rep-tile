# ![RepTile — Your training. Your progress.](.github/reptile-banner.png)

**RepTile** is an offline-first strength training diary for web, Android and iOS. Log a workout without an account, keep your history on your device and choose whether to sync across devices.

**[v0.13.0 beta](CHANGELOG.md#0130-beta)** · [Self-host with Docker](#self-hosting-with-docker) · [Privacy policy](PRIVACY.md)

## What you can do

- **Plan your training.** Start with a template or build your own routines, supersets and circuits.
- **Log a workout.** Find exercises with video demonstrations, calculate warm-up sets and track rest from the lock screen.
- **Track progress.** Review your training calendar, personal records and strength trends. Set a progression rule to suggest the next weight.
- **Keep your data.** Import workouts from Strong or Hevy, export JSON or CSV, and restore your diary from a JSON backup.

## Self-hosting with Docker

Run the web app with Docker and the Compose plugin.

```sh
git clone https://github.com/dev-reedus/rep-tile.git
cd rep-tile
docker compose -f infra/docker-compose.yml up -d --build --wait
```

Open [localhost:8092](http://localhost:8092) and choose **Continue offline**. The default setup runs without a database server. For HTTPS, updates or optional accounts and sync, follow the [self-hosting guide](infra/README.md).

## Documentation

| Guide                                                | What's inside                                                                                                                                       |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Using RepTile](apps/client/README.md)               | Workouts, exercise demos, history, imports, passkeys and sync                                                                                       |
| [Self-hosting](infra/README.md)                      | Docker, reverse proxies, upgrades and SSH administration                                                                                            |
| [API server](apps/server/README.md)                  | Local API setup, registration, email, rate limits and diagnostics                                                                                   |
| Operations                                           | [Private status](infra/README.md#account-administration-over-ssh), [log rotation](infra/LOGGING.md) and [encrypted backups](infra/backup/README.md) |
| [Development](CONTRIBUTING.md)                       | Run the app locally, test changes and build for Android or iOS                                                                                      |
| [Exercise library](packages/exercise-data/README.md) | Catalog generation, Gym visual media and licensed MoveKit builds                                                                                    |

## License

RepTile’s code is available under the [MIT license](LICENSE).

The logo is based on a concept by [jabrele](https://jabrele.artstation.com/).

The exercise media in `packages/exercise-data/media/` and its copies in built apps have separate terms.

> Exercise media (images & GIFs) is © Gym visual and redistributed here with permission, at 180×180 resolution. Keep the © Gym visual — https://gymvisual.com/ attribution intact. Reuse is governed by Gym visual's Terms & Conditions; obtain your own license there before reusing the media.

Both editions include adapted [MoveKit](https://movekit.com/) exercise metadata
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) for compatibility.
The default exercise names, muscles and instructions derive from
[exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) (MIT,
© 2026 Hasan Emir Yıldırım). See [third-party notices](packages/exercise-data/LICENSES.md) or **Settings → About → Open-source licenses** in the app.
