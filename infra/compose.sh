# Sourced by the deployment and backup scripts from the infra directory.
# Let Compose parse the environment file without evaluating it as shell code.
compose=("${docker[@]}" compose --env-file "${env_file:-.env}" -f docker-compose.yml)
compose_setting() {
  "${compose[@]}" config --environment | sed -n "s/^$1=//p"
}
web_enabled=$(compose_setting REPTILE_WEB_ENABLED)
api_enabled=$(compose_setting REPTILE_API_ENABLED)
web_enabled=${web_enabled:-true}
api_enabled=${api_enabled:-false}
case "$web_enabled:$api_enabled" in
  true:false) ;;
  true:true|false:true)
    network=$(compose_setting REPTILE_PROXY_NETWORK)
    compose=("${docker[@]}" compose --env-file "${env_file:-.env}" -f compose.api.yml)
    if [ "$web_enabled" = true ]; then
      compose+=(-f compose.web.yml)
      if [[ $(compose_setting REPTILE_WEB_HOST) == reptile.reedus.dev &&
            $(compose_setting REPTILE_API_HOST) == reptile-api.reedus.dev ]]; then
        compose+=(-f compose.android.yml)
      fi
    fi
    if [ -n "$network" ]; then
      compose+=(-f compose.network.yml)
    fi
    ;;
  false:false) echo "Enable at least one of the web client and API." >&2; exit 2 ;;
  *) echo "REPTILE_WEB_ENABLED and REPTILE_API_ENABLED must be true or false." >&2; exit 2 ;;
esac

image_tag=$(compose_setting REPTILE_IMAGE_TAG)
if [ -n "$image_tag" ]; then
  if [[ ! $image_tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    echo "Set REPTILE_IMAGE_TAG to a release such as v1.2.3 or leave it empty to build locally." >&2
    exit 2
  fi
  if [ "$api_enabled" = true ]; then
    compose+=(-f compose.image.server.yml)
  fi
  if [ "$web_enabled" = true ]; then
    compose+=(-f compose.image.web.yml)
  fi
fi

if [[ $web_enabled == true && -n $(compose_setting REPTILE_OFFICIAL_WEB_DIR) ]]; then
  compose+=(-f compose.official.yml)
fi

if [[ $web_enabled == true ]]; then
  case "$(compose_setting REPTILE_MEDIA_PROVIDER)" in
    ""|gymvisual) ;;
    movekit)
      if [[ -n $(compose_setting REPTILE_OFFICIAL_WEB_DIR) || $(compose_setting REPTILE_MOVEKIT_DIR) != /* ]]; then
        echo "Set an absolute REPTILE_MOVEKIT_DIR and clear REPTILE_OFFICIAL_WEB_DIR." >&2
        exit 2
      fi
      compose+=(-f compose.movekit.yml)
      ;;
    *) echo "Unknown REPTILE_MEDIA_PROVIDER" >&2; exit 2 ;;
  esac
fi
