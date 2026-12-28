#!/bin/sh
# Keep the immutable assets shared across deployments, including offline installs.
set -eu
cd /usr/share/nginx/html
origin=${REPTILE_API_ORIGIN:-}
media=""
if [ "${REPTILE_MEDIA_PROVIDER:-}" = movekit ]; then
  test -s /srv/movekit/current.json || { echo "Deploy MoveKit media first" >&2; exit 1; }
  media='<meta name="reptile-media" content="movekit" />'
fi
if [ -z "$origin$media" ]; then
  cp index.html sw.js /tmp/
  exit 0
fi
api=""
if [ -n "$origin" ]; then
  case "$origin" in
    *[!a-z0-9.:/-]*) echo "Invalid REPTILE_API_ORIGIN" >&2; exit 1 ;;
  esac
  if ! printf '%s\n' "$origin" | grep -Eq '^https://[a-z0-9-]+(\.[a-z0-9-]+)+$'; then
    echo "Expected REPTILE_API_ORIGIN=https://api.example.com" >&2
    exit 1
  fi
  api="<meta name=\"reptile-api\" content=\"$origin\" />"
fi
sed "s|</head>|$api$media</head>|" index.html > /tmp/index.html
grep -q 'name="reptile-' /tmp/index.html
# Workbox records the content hash of index.html in the precache manifest.
old=$(md5sum index.html | cut -d' ' -f1)
new=$(md5sum /tmp/index.html | cut -d' ' -f1)
grep -q "$old" sw.js
sed "s/$old/$new/g" sw.js > /tmp/sw.js
