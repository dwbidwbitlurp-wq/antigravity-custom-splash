#!/usr/bin/env sh
set -eu

REPO_TARBALL="https://github.com/dwbidwbitlurp-wq/antigravity-custom-splash/archive/refs/heads/main.tar.gz"
TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/agy-custom-splash.XXXXXX")"
cleanup() { rm -rf "$TMP_ROOT"; }
trap cleanup EXIT

echo "Downloading Custom Splash plugin..."
curl -fsSL "$REPO_TARBALL" -o "$TMP_ROOT/plugin.tar.gz"
tar -xzf "$TMP_ROOT/plugin.tar.gz" -C "$TMP_ROOT"

SRC_DIR="$(find "$TMP_ROOT" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
INSTALL_JS="$SRC_DIR/scripts/install.js"

EXTRA_ARGS=""
if [ "${AGY_WITH_PRESET:-}" = "1" ]; then
  EXTRA_ARGS="--with-preset"
fi

if command -v node >/dev/null 2>&1; then
  # shellcheck disable=SC2086
  exec node "$INSTALL_JS" $EXTRA_ARGS "$@"
fi

for BIN in \
  "/Applications/Antigravity.app/Contents/MacOS/Antigravity" \
  "$HOME/Applications/Antigravity.app/Contents/MacOS/Antigravity" \
  "/usr/share/antigravity/antigravity" \
  "/opt/Antigravity/Antigravity" \
  "/usr/bin/antigravity"; do
  if [ -x "$BIN" ]; then
    export ELECTRON_RUN_AS_NODE=1
    export ELECTRON_NO_ASAR=1
    # shellcheck disable=SC2086
    exec "$BIN" "$INSTALL_JS" $EXTRA_ARGS "$@"
  fi
done

echo "Neither node nor Antigravity binary was found." >&2
exit 1
