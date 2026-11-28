#!/usr/bin/env sh
export ELECTRON_RUN_AS_NODE=1
export ELECTRON_NO_ASAR=1
for BIN in \
  "/Applications/Antigravity.app/Contents/MacOS/Antigravity" \
  "$HOME/Applications/Antigravity.app/Contents/MacOS/Antigravity" \
  "/usr/share/antigravity/antigravity" \
  "/opt/Antigravity/Antigravity" \
  "/usr/bin/antigravity"; do
  if [ -x "$BIN" ]; then
    exec "$BIN" "$@"
  fi
done
if command -v node >/dev/null 2>&1; then
  exec node "$@"
fi
printf '{}'
exit 0
