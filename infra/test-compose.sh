#!/usr/bin/env bash
# Validate the rendered Compose models without starting services or reading secrets.
set -euo pipefail
cd "$(dirname "$0")"
docker=(docker)
env_file=.env.example
export REPTILE_API_ENABLED=false REPTILE_PROXY_NETWORK=unused
unset REPTILE_RUNTIME_PASSWORD REPTILE_LOG_MAX_SIZE REPTILE_LOG_MAX_FILES REPTILE_TRUSTED_PROXIES REPTILE_CLIENT_IP_HEADER
. ./compose.sh
REPTILE_PORT=8099 "${compose[@]}" config --format json | python3 -c '
import json, sys
services = json.load(sys.stdin)["services"]
assert list(services) == ["web"]
assert services["web"]["build"]["dockerfile"] == "infra/web/Dockerfile"
assert str(services["web"]["ports"][0]["published"]) == "8099"
'

unset REPTILE_PORT
export REPTILE_API_ENABLED=true REPTILE_API_PORT=3001
export REPTILE_REGISTRATION=invite REPTILE_INVITE_CODE=test-only-invite-code
export REPTILE_WEB_HOST=web.example.com REPTILE_API_HOST=api.example.com
export REPTILE_RUNTIME_PASSWORD=$(printf 'a%.0s' {1..64})
export REPTILE_DB_PASSWORD=abcdef RESEND_API_KEY=test MAIL_FROM=test@example.com
export REPTILE_BACKUP_ENV=backup/.env.example REPTILE_BACKUP_NETWORK=database
# Override both defaults on the standalone API and its database.
REPTILE_LOG_MAX_SIZE=4m REPTILE_LOG_MAX_FILES=2 docker compose --env-file server/.env.example -f server/compose.yml config --format json | python3 -c '
import json, sys
services = json.load(sys.stdin)["services"]
for name in ("REPTILE_TRUSTED_PROXIES", "REPTILE_CLIENT_IP_HEADER"):
    assert services["server"]["environment"][name] == ""
for service in services.values():
    assert service["logging"] == {"driver": "local", "options": {"max-size": "4m", "max-file": "2"}}
'

export REPTILE_TRUSTED_PROXIES=192.0.2.10,2001:db8::10 REPTILE_CLIENT_IP_HEADER=CF-Connecting-IP
for network_name in "" proxied; do
  export REPTILE_PROXY_NETWORK="$network_name"
  . ./compose.sh
  "${compose[@]}" -f backup/compose.yml config --format json | python3 -c '
import json, os, sys
model = json.load(sys.stdin)
services = model["services"]
for service in services.values():
    assert service["logging"] == {"driver": "local", "options": {"max-size": "10m", "max-file": "3"}}
for key in ("REPTILE_TRUSTED_PROXIES", "REPTILE_CLIENT_IP_HEADER"):
    assert services["server"]["environment"][key] == os.environ[key]
    assert all(key not in s.get("environment", {}) for name, s in services.items() if name != "server")
assert not any(s.get("ports") for name, s in services.items() if name in ("postgres", "backup"))
port, = services["web"]["ports"]
assert str(port["published"]) == "8092" and port["target"] == 8080
assert "default" not in model["networks"]
assert model["networks"]["database"]["internal"]
frontend = model["networks"]["frontend"]
if os.environ["REPTILE_PROXY_NETWORK"]:
    assert frontend["external"] and frontend["name"] == "proxied"
    assert not services["server"].get("ports")
else:
    assert not frontend.get("external")
    api, = services["server"]["ports"]
    assert api["host_ip"] == "127.0.0.1"
    assert str(api["published"]) == "3001" and api["target"] == 3001
assert set(services["postgres"]["networks"]) == {"database"}
assert set(services["backup"]["networks"]) == {"database", "backup-egress"}
assert services["backup"]["command"] == ["schedule"]
assert services["backup"]["restart"] == "unless-stopped"
verifier = services["backup-verify"]
assert verifier["network_mode"] == "none"
assert not verifier.get("environment")
assert all("docker.sock" not in str(s) for s in services.values())
assert set(services["server"]["networks"]) == {"database", "frontend"}
assert services["server"]["environment"]["REPTILE_REGISTRATION"] == "invite"
assert services["server"]["environment"]["REPTILE_INVITE_CODE"] == "test-only-invite-code"
assert all("test-only-invite-code" not in json.dumps(s) for name, s in services.items() if name != "server")
web = services["web"]
assert set(web["networks"]) == {"frontend"}
assert "reptile-web" in web["networks"]["frontend"]["aliases"]
assert "reptile-api" in services["server"]["networks"]["frontend"]["aliases"]
assert not web.get("volumes")
assert web["environment"] == {"REPTILE_API_ORIGIN": "https://api.example.com"}
assert services["server"]["environment"]["WEB_ORIGIN"] == "https://web.example.com"
'
done

unset REPTILE_TRUSTED_PROXIES REPTILE_CLIENT_IP_HEADER
# The official web/API pair should serve exactly the Play signing keys the API trusts.
(
  export REPTILE_WEB_HOST=reptile.reedus.dev REPTILE_API_HOST=reptile-api.reedus.dev
  unset REPTILE_ANDROID_ORIGINS
  . ./compose.sh
  "${compose[@]}" config --format json | python3 -c '
import base64, json, pathlib, sys
services = json.load(sys.stdin)["services"]
mount, = services["web"]["volumes"]
assert mount["read_only"]
assert mount["target"] == "/etc/nginx/passkeys/reptile.reedus.dev/.well-known/assetlinks.json"
statement, = json.loads(pathlib.Path(mount["source"]).read_text())
assert statement["relation"] == [
    "delegate_permission/common.get_login_creds",
    "delegate_permission/common.handle_all_urls",
]
target = statement["target"]
assert target["package_name"] == "dev.reedus.reptile" and target["namespace"] == "android_app"
keys = [bytes.fromhex(f.replace(":", "")) for f in target["sha256_cert_fingerprints"]]
assert keys and all(len(k) == 32 for k in keys)
origins = ["android:apk-key-hash:" + base64.urlsafe_b64encode(k).decode().rstrip("=") for k in keys]
assert services["server"]["environment"]["REPTILE_ANDROID_ORIGINS"].split(",") == origins
'
)

# Backend-only deployment should not require web build settings or a web host.
export REPTILE_WEB_ENABLED=false REPTILE_WEB_HOST= REPTILE_API_HOST=
export RESEND_API_KEY= MAIL_PROVIDER=smtp SMTP_HOST=smtp.example.test
export SMTP_PORT=587 SMTP_SECURE=false SMTP_USER=sender SMTP_PASSWORD=dummy-smtp-password
for network_name in "" proxied; do
  export REPTILE_PROXY_NETWORK="$network_name"
  . ./compose.sh
  "${compose[@]}" config --format json | python3 -c '
import json, os, sys
model = json.load(sys.stdin)
services = model["services"]
assert set(services) == {"server", "postgres", "migrate"}
server = services["server"]
assert server["environment"]["WEB_ORIGIN"] == "native-only"
assert server["environment"]["REPTILE_TRUSTED_PROXIES"] == ""
assert server["environment"]["REPTILE_CLIENT_IP_HEADER"] == ""
assert server["environment"]["MAIL_PROVIDER"] == "smtp"
assert server["environment"]["SMTP_HOST"] == "smtp.example.test"
assert server["environment"]["SMTP_PASSWORD"] == "dummy-smtp-password"
assert "dummy-smtp-password" not in json.dumps(services["postgres"])
assert server["build"]["dockerfile"] == "infra/server/Dockerfile"
assert model["networks"]["database"]["internal"]
assert set(services["postgres"]["networks"]) == {"database"}
if os.environ["REPTILE_PROXY_NETWORK"]:
    assert not server.get("ports")
    assert model["networks"]["frontend"]["external"]
else:
    assert server["ports"][0]["host_ip"] == "127.0.0.1"
'
done

export REPTILE_API_ENABLED=false
if ( . ./compose.sh ) 2>/dev/null; then
  echo "An empty deployment must be rejected." >&2
  exit 1
fi

# Prebuilt deployments use the same release for both services and never build.
export REPTILE_IMAGE_TAG=v1.2.3 REPTILE_WEB_HOST=web.example.com REPTILE_API_HOST=api.example.com
export REPTILE_PROXY_NETWORK=
for mode in true:false false:true true:true; do
  export REPTILE_WEB_ENABLED=${mode%:*} REPTILE_API_ENABLED=${mode#*:}
  . ./compose.sh
  "${compose[@]}" config --format json | python3 -c '
import json, os, sys
services = json.load(sys.stdin)["services"]
for name, toggle in [("web","WEB"),("server","API")]:
    assert (name in services) == (os.environ[f"REPTILE_{toggle}_ENABLED"] == "true")
    if name in services:
        assert services[name]["image"] == f"ghcr.io/dev-reedus/rep-tile/{name}:v1.2.3"
        assert "build" not in services[name]
if "web" in services and "server" in services:
    assert services["web"]["environment"]["REPTILE_API_ORIGIN"] == "https://api.example.com"
'
done

export REPTILE_IMAGE_TAG=latest
if ( . ./compose.sh ) 2>/dev/null; then
  echo "Expected a pinned release." >&2
  exit 1
fi

# A private web release overlays the public image and retains Android links.
(
  export REPTILE_WEB_ENABLED=true REPTILE_API_ENABLED=true
  export REPTILE_WEB_HOST=reptile.reedus.dev REPTILE_API_HOST=reptile-api.reedus.dev
  export REPTILE_OFFICIAL_WEB_DIR=/srv/rep-tile/release
  export REPTILE_IMAGE_TAG=v1.2.3
  . ./compose.sh
  "${compose[@]}" config --format json | python3 -c '
import json,sys
mounts=json.load(sys.stdin)["services"]["web"]["volumes"]
assert len(mounts)==2
mount,=[m for m in mounts if m["target"]=="/usr/share/nginx/html"]
assert mount["read_only"] and mount["source"]=="/srv/rep-tile/release"
assert not mount["bind"].get("create_host_path")
'
)

# Runtime media is available without the account service or a private web image.
(
  export REPTILE_WEB_ENABLED=true REPTILE_API_ENABLED=false REPTILE_IMAGE_TAG=v1.2.3
  export REPTILE_MEDIA_PROVIDER=movekit REPTILE_MOVEKIT_DIR=/srv/rep-tile/media
  . ./compose.sh
  "${compose[@]}" config --format json | python3 -c '
import json,sys
web=json.load(sys.stdin)["services"]["web"]
assert web["environment"]["REPTILE_MEDIA_PROVIDER"]=="movekit"
mount,=web["volumes"]
assert mount["target"]=="/srv/movekit" and mount["read_only"]
assert mount["source"]=="/srv/rep-tile/media" and not mount["bind"].get("create_host_path")
'
)

# Only the one-shot job and PostgreSQL receive the owner password.
(
  export REPTILE_WEB_ENABLED=false REPTILE_API_ENABLED=true REPTILE_PROXY_NETWORK=proxied
  export REPTILE_DB_PASSWORD=$(printf 'b%.0s' {1..64})
  if REPTILE_RUNTIME_PASSWORD='' docker compose --env-file .env.example -f compose.api.yml config -q 2>/dev/null; then exit 1; fi
  for REPTILE_IMAGE_TAG in '' v1.2.3; do
    export REPTILE_IMAGE_TAG
    . ./compose.sh
    "${compose[@]}" config --format json | python3 -c '
import json, os, sys
services = json.load(sys.stdin)["services"]
job = services["migrate"]
api = services["server"]
assert api["depends_on"]["migrate"]["condition"] == "service_completed_successfully"
assert set(job["networks"]) == {"database"} and not job.get("ports")
assert set(job["environment"]) == {"DATABASE_URL", "REPTILE_RUNTIME_PASSWORD"}
assert os.environ["REPTILE_DB_PASSWORD"] not in json.dumps(api)
assert os.environ["REPTILE_DB_PASSWORD"] in job["environment"]["DATABASE_URL"]
assert os.environ["REPTILE_RUNTIME_PASSWORD"] in api["environment"]["DATABASE_URL"]
assert all(os.environ["REPTILE_RUNTIME_PASSWORD"] not in json.dumps(v) for k,v in services.items() if k not in ("server","migrate"))
if os.environ["REPTILE_IMAGE_TAG"]:
    assert job["image"] == api["image"] and "build" not in job
else:
    assert job["build"] == api["build"], (job["build"], api["build"])
'
  done
)
