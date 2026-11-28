#!/usr/bin/env node
"use strict";
process.noAsar = true;

const path = require("path");
const fs = require("fs");
const core = require("./splash-core.js");

function applyCustomSplash(options = {}) {
  const assetsDir = core.resolveAssetsDir(options.assetsDir || options.customDir);
  if (!assetsDir) {
    return { ok: false, status: "MISSING_CUSTOM_ASSETS" };
  }
  for (const resDir of core.getCandidateResourcesDirs(options.resDir)) {
    const distDir = path.join(resDir, "app", "dist");
    if (
      fs.existsSync(path.join(distDir, "preload.js")) &&
      fs.existsSync(path.join(distDir, "loadingOverlay.js"))
    ) {
      const res = core.patchDistDir(distDir, assetsDir);
      return Object.assign({ resDir }, res);
    }
  }
  return { ok: false, status: "NO_APP_DIR" };
}

module.exports = {
  applyCustomSplash,
  OVERLAY_MARKER: core.OVERLAY_MARKER,
  PRELOAD_START: core.PRELOAD_START,
  PRELOAD_END: core.PRELOAD_END,
};

if (require.main === module) {
  const result = applyCustomSplash();
  if (!result.ok) {
    if (result.status === "NO_APP_DIR") {
      console.log("STATUS=NO_APP_DIR (Unpacked resources/app not found; run scripts/install.js first)");
      process.exit(2);
    }
    console.log("STATUS=" + result.status);
    process.exit(1);
  }
  console.log("OVERLAY=" + result.overlay);
  console.log("PRELOAD=" + result.preload);
  console.log("STATUS=" + result.status);
}
