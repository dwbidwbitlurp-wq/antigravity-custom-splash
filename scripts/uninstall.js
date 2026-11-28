#!/usr/bin/env node
"use strict";
process.noAsar = true;

const fs = require("fs");
const os = require("os");
const path = require("path");
const core = require("./splash-core.js");

function writeWindowsUninstallCmd(info, backupAsar) {
  const outPath = path.join(os.tmpdir(), "Uninstall-Custom-Splash.cmd");
  const lines = [
    "@echo off",
    "setlocal",
    "echo Closing Antigravity to restore stock app.asar...",
    "taskkill /IM Antigravity.exe >nul 2>nul",
    "for /L %%I in (1,1,20) do (",
    `  move /Y "${backupAsar}" "${info.asarPath}" >nul 2>nul && goto :restored`,
    "  timeout /t 1 /nobreak >nul",
    ")",
    "echo Could not restore app.asar. Close Antigravity and retry.",
    "pause",
    "exit /b 1",
    ":restored",
    `if exist "${info.appDir}" rmdir /s /q "${info.appDir}" >nul 2>nul`,
    "echo Uninstalled! Launching Antigravity...",
    info.exePath ? `start "" "${info.exePath}"` : "",
    "exit /b 0",
  ].filter(Boolean);
  fs.writeFileSync(outPath, lines.join("\r\n") + "\r\n", "utf8");
  return outPath;
}

function run() {
  const argv = process.argv.slice(2);
  let appDirArg = "";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--app-dir" && argv[i + 1]) appDirArg = argv[i + 1];
  }

  const info = core.detectAntigravity({ appDir: appDirArg });
  if (info.found && fs.existsSync(info.appDir)) {
    const distDir = path.join(info.appDir, "dist");
    const preloadPath = path.join(distDir, "preload.js");
    const overlayPath = path.join(distDir, "loadingOverlay.js");
    const origBackup = overlayPath + ".orig-backup";

    const hasRudex = fs.existsSync(path.join(info.appDir, "rudex-patch-meta.json"));
    const hasStandaloneMeta = fs.existsSync(path.join(info.appDir, core.META_FILENAME));
    const asarBackup = info.backups && info.backups.length > 0 ? info.backups[info.backups.length - 1] : "";

    if (hasStandaloneMeta && !hasRudex && asarBackup && fs.existsSync(asarBackup) && !fs.existsSync(info.asarPath)) {
      try {
        fs.renameSync(asarBackup, info.asarPath);
        fs.rmSync(info.appDir, { recursive: true, force: true });
        console.log("RESTORED=ASAR");
      } catch (_err) {
        if (process.platform === "win32") {
          const cmdPath = writeWindowsUninstallCmd(info, asarBackup);
          console.log(`UNINSTALL_CMD=${cmdPath}`);
          console.log("STATUS=LOCKED_NEEDS_CLOSE");
          return;
        }
      }
    } else {
      if (core.stripNewchatFromPreload(preloadPath)) {
        console.log("PRELOAD=CLEANED");
      }
      if (fs.existsSync(origBackup)) {
        const stockOverlay = fs.readFileSync(origBackup, "utf8");
        core.validateCommonJs(stockOverlay, overlayPath);
        core.writeFileAtomic(overlayPath, stockOverlay);
        fs.unlinkSync(origBackup);
        console.log("OVERLAY=RESTORED");
      }
    }

    const stagingDir = path.join(info.resourcesDir, ".custom-splash-staging");
    if (fs.existsSync(stagingDir)) {
      try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch (_) {}
    }
  }

  const pluginDir = path.join(core.getPluginsBaseDir(), "custom-splash");
  if (fs.existsSync(pluginDir)) {
    try {
      fs.rmSync(pluginDir, { recursive: true, force: true });
      console.log(`PLUGIN_REMOVED=${pluginDir}`);
    } catch (_err) {
      console.log(`PLUGIN_PARTIAL_LOCKED=${pluginDir}`);
    }
  }

  console.log("STATUS=UNINSTALLED");
}

run();
