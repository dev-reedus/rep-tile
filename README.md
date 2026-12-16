# rep-tile

Offline-first strength training log with progress charts and optional sync. Web, Android &amp; iOS. Self-hostable.

## Development

Needs Node (see `.nvmrc`) and pnpm.

```sh
pnpm install
pnpm --filter @reptile/client dev   # web app on localhost
pnpm test                           # unit tests
pnpm e2e                            # browser tests (Playwright)
pnpm typecheck && pnpm lint
```

### Phones (Capacitor)

```sh
pnpm --filter @reptile/client cap:sync   # build the web app and copy it into android/ and ios/
```

Run `cap:sync` again after any dependency update, before building for iOS:
`ios/App/CapApp-SPM/Package.swift` points at the plugins' exact folders in
pnpm's store (`node_modules/.pnpm/<name>@<version>…`), so a new version
breaks the iOS build until it is regenerated.

`jeep-sqlite` and `sql.js` (the web database) are pinned to exact versions
that are known to work together; update them together.

## License

MIT, see [LICENSE](LICENSE). Third-party notices: [LICENSES.md](packages/exercise-data/LICENSES.md) and
Settings → About → Open-source licenses in the app. Privacy: [PRIVACY.md](PRIVACY.md).
