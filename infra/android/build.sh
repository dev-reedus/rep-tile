#!/usr/bin/env bash
# Build the unsigned Play bundle. Keep upload credentials out of build scripts.
set -euo pipefail
cd "$(dirname "$0")/../.."
studio_java="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
if [[ -z ${JAVA_HOME:-} && -x "$studio_java/bin/java" ]]; then
  export JAVA_HOME="$studio_java"
fi
# Explicitly override Vite's .env.local so a developer endpoint cannot leak in.
export VITE_API_ORIGIN=${REPTILE_ANDROID_API_ORIGIN:-}
if [[ $VITE_API_ORIGIN == https://reptile-api.reedus.dev ]]; then
  export VITE_PASSKEY_RP_ID=reptile.reedus.dev
fi
node --input-type=module <<'JS'
const url = process.env.VITE_API_ORIGIN;
if (url && (!url.startsWith("https://") || new URL(url).origin !== url))
  throw Error("Set REPTILE_ANDROID_API_ORIGIN to an HTTPS origin without a trailing slash");
JS
echo "Default server: ${VITE_API_ORIGIN:-none}"
pnpm --filter @reptile/client exec node scripts/licenses.mjs --check
pnpm --filter @reptile/client build --mode native
pnpm --filter @reptile/client exec cap sync android
cd apps/client/android
./gradlew :app:bundleRelease :app:lintRelease --console plain --quiet
bundle=app/build/outputs/bundle/release/app-release.aab
test -s "$bundle"
echo "Unsigned bundle: $PWD/$bundle"
