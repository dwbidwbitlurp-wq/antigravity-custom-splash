"use strict";
process.noAsar = true;

const fs = require("fs");
const path = require("path");
const core = require("./splash-core.js");

function drainStdinSafe() {
  try {
    if (!process.stdin.isTTY) {
      fs.readFileSync(0, "utf8");
    }
  } catch (_) {}
}

function main() {
  drainStdinSafe();
  const assetsDir = core.resolveAssetsDir();
  if (!assetsDir) return;
  core.syncUserDataMirror(assetsDir);

  for (const resDir of core.getCandidateResourcesDirs()) {
    const distDir = path.join(resDir, "app", "dist");
    if (
      !fs.existsSync(path.join(distDir, "loadingOverlay.js")) ||
      !fs.existsSync(path.join(distDir, "preload.js"))
    ) {
      continue;
    }
    if (core.isDistSynced(assetsDir, distDir)) return;
    core.patchDistDir(distDir, assetsDir);
    return;
  }
}

try {
  main();
} catch (_) {}

process.stdout.write("{}");
process.exit(0);
