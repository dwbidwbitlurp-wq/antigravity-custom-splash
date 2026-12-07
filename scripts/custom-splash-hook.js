"use strict";
process.noAsar = true;

const fs = require("fs");
const path = require("path");
const cp = require("child_process");
const core = require("./splash-core.js");
let autoUpdate = null;
try { autoUpdate = require("./auto-update.js"); } catch (_) {}

function drainStdinSafe() {
  try {
    if (!process.stdin.isTTY) {
      fs.readFileSync(0, "utf8");
    }
  } catch (_) {}
}

function maybeScheduleAutoUpdate() {
  // Non-blocking background auto-update check (only spawns when 6h interval or error retry elapsed; never delays hook exit)
  try {
    if (autoUpdate && typeof autoUpdate.shouldCheckNow === "function" && autoUpdate.shouldCheckNow(autoUpdate.readState(), false)) {
      const updaterScript = path.join(__dirname, "auto-update.js");
      if (fs.existsSync(updaterScript)) {
        const child = cp.spawn(process.execPath, [updaterScript, "--quiet"], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
          env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", ELECTRON_NO_ASAR: "1" },
        });
        if (child && child.unref) child.unref();
      }
    }
  } catch (_) {}
}

function main() {
  drainStdinSafe();
  const assetsDir = core.resolveAssetsDir();
  if (assetsDir) {
    core.syncUserDataMirror(assetsDir);

    for (const resDir of core.getCandidateResourcesDirs()) {
      const distDir = path.join(resDir, "app", "dist");
      if (
        !fs.existsSync(path.join(distDir, "loadingOverlay.js")) ||
        !fs.existsSync(path.join(distDir, "preload.js"))
      ) {
        continue;
      }
      if (core.isDistSynced(assetsDir, distDir)) break;
      core.patchDistDir(distDir, assetsDir);
      break;
    }
  }

  maybeScheduleAutoUpdate();
}

try {
  main();
} catch (_) {}

process.stdout.write("{}");
process.exit(0);
