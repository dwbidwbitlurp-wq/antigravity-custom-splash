#!/usr/bin/env node
"use strict";
process.noAsar = true;

const fs = require("fs");
const os = require("os");
const path = require("path");
const core = require("./splash-core.js");

const REPO_ROOT = path.resolve(__dirname, "..");

function parseArgs(argv) {
  let appDir = "";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--app-dir" && argv[i + 1]) {
      appDir = argv[i + 1];
      i += 1;
    } else if (argv[i].startsWith("--app-dir=")) {
      appDir = argv[i].slice("--app-dir=".length);
    }
  }
  return {
    appDir,
    dryRun: argv.includes("--dry-run"),
    statusOnly: argv.includes("--status"),
    noSyncPlugin: argv.includes("--no-sync-plugin"),
    withPreset: argv.includes("--with-preset"),
  };
}

function syncPluginToGlobalConfig() {
  const targetDir = path.join(core.getPluginsBaseDir(), "custom-splash");
  if (path.resolve(REPO_ROOT) !== path.resolve(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
    for (const file of ["plugin.json", "hooks.json", "mcp_config.json"]) {
      const src = path.join(REPO_ROOT, file);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(targetDir, file));
    }
    for (const dir of ["assets", "scripts", "skills", "presets"]) {
      const srcDir = path.join(REPO_ROOT, dir);
      if (fs.existsSync(srcDir)) core.copyDirRecursiveSync(srcDir, path.join(targetDir, dir));
    }
  }

  if (process.platform !== "win32") {
    for (const rel of [
      "scripts/hook-runner.sh",
      "scripts/apply.js",
      "scripts/apply-preset.js",
      "scripts/install.js",
      "scripts/uninstall.js",
      "scripts/custom-splash-hook.js",
      "scripts/custom-splash-mcp.js",
      "scripts/auto-update.js",
    ]) {
      const p = path.join(targetDir, rel);
      try { if (fs.existsSync(p)) fs.chmodSync(p, 0o755); } catch (_) {}
    }
  }

  const useRunner = process.platform === "darwin" || !core.hasSystemNode();
  if (useRunner) {
    const hookCmd =
      process.platform === "win32"
        ? "cmd /c scripts\\hook-runner.cmd scripts\\custom-splash-hook.js"
        : "sh ./scripts/hook-runner.sh ./scripts/custom-splash-hook.js";
    const hooksObj = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "hooks.json"), "utf8"));
    for (const group of Object.values(hooksObj)) {
      if (!group || typeof group !== "object") continue;
      for (const list of Object.values(group)) {
        if (!Array.isArray(list)) continue;
        for (const item of list) {
          if (item && typeof item.command === "string") item.command = hookCmd;
        }
      }
    }
    fs.writeFileSync(path.join(targetDir, "hooks.json"), JSON.stringify(hooksObj, null, 2) + "\n", "utf8");

    const mcpObj =
      process.platform === "win32"
        ? {
            mcpServers: {
              "custom-splash-guard": {
                command: "cmd",
                args: ["/c", "${PLUGIN_ROOT}\\scripts\\hook-runner.cmd", "${PLUGIN_ROOT}/scripts/custom-splash-mcp.js"],
              },
            },
          }
        : {
            mcpServers: {
              "custom-splash-guard": {
                command: "sh",
                args: ["${PLUGIN_ROOT}/scripts/hook-runner.sh", "${PLUGIN_ROOT}/scripts/custom-splash-mcp.js"],
              },
            },
          };
    fs.writeFileSync(path.join(targetDir, "mcp_config.json"), JSON.stringify(mcpObj, null, 2) + "\n", "utf8");
  }

  return targetDir;
}

function writeWindowsActivator(info, stagingDir, backupPath) {
  const actPath = path.join(os.tmpdir(), "Activate-Custom-Splash.cmd");
  const lines = [
    "@echo off",
    "setlocal",
    "echo Closing Antigravity to activate custom splash...",
    "taskkill /IM Antigravity.exe >nul 2>nul",
    "for /L %%I in (1,1,20) do (",
    `  move /Y "${info.asarPath}" "${backupPath}" >nul 2>nul && goto :swapped`,
    "  timeout /t 1 /nobreak >nul",
    ")",
    "echo Could not move app.asar. Please close Antigravity completely and re-run this script.",
    "pause",
    "exit /b 1",
    ":swapped",
    `if exist "${info.appDir}" rmdir /s /q "${info.appDir}" >nul 2>nul`,
    `move /Y "${stagingDir}" "${info.appDir}" >nul`,
    "echo Custom splash activated! Launching Antigravity...",
    info.exePath ? `start "" "${info.exePath}"` : "",
    "exit /b 0",
  ].filter(Boolean);
  fs.writeFileSync(actPath, lines.join("\r\n") + "\r\n", "utf8");
  return actPath;
}

function printStatus(info) {
  const pluginDir = path.join(core.getPluginsBaseDir(), "custom-splash");
  const distDir = path.join(info.resourcesDir || "", "app", "dist");
  const hasPlugin = fs.existsSync(path.join(pluginDir, "plugin.json"));
  const hasRudexApp = info.found && fs.existsSync(path.join(info.appDir, "rudex-patch-meta.json"));
  const synced =
    info.found && fs.existsSync(distDir) && (!fs.existsSync(info.asarPath) || hasRudexApp)
      ? core.isDistSynced(core.resolveAssetsDir(path.join(REPO_ROOT, "assets")), distDir)
      : false;

  console.log("=== Custom Splash Status ===");
  console.log(`App detected: ${info.found ? "YES" : "NO"}`);
  if (info.found) {
    console.log(`Resources dir: ${info.resourcesDir}`);
    console.log(`App version: ${info.appVersion}`);
    console.log(`Rudex present: ${fs.existsSync(path.join(info.appDir, "rudex-patch-meta.json")) ? "YES" : "NO"}`);
    console.log(`Active dist patched: ${synced ? "YES" : "NO"}`);
  }
  console.log(`Global plugin installed: ${hasPlugin ? pluginDir : "NO"}`);
}

function run() {
  const opts = parseArgs(process.argv.slice(2));
  const info = core.detectAntigravity({ appDir: opts.appDir });
  if (opts.statusOnly) {
    printStatus(info);
    return;
  }

  const assetsDir = path.join(REPO_ROOT, "assets");
  if (!fs.existsSync(path.join(assetsDir, "splash.html"))) {
    console.log("STATUS=MISSING_ASSETS");
    process.exit(1);
  }

  if (opts.dryRun) {
    console.log(`DRY_RUN_APP_FOUND=${info.found ? "YES" : "NO"}`);
    console.log(`DRY_RUN_RESOURCES=${info.resourcesDir || "NONE"}`);
    console.log(`DRY_RUN_MODE=${info.found && !fs.existsSync(info.asarPath) ? "DIRECT_APP_DIR" : "ASAR_UNPACK"}`);
    console.log("STATUS=DRY_RUN_OK");
    return;
  }

  let installedPluginDir = path.join(core.getPluginsBaseDir(), "custom-splash");
  if (!opts.noSyncPlugin) {
    installedPluginDir = syncPluginToGlobalConfig();
    console.log(`PLUGIN_SYNCED=${installedPluginDir}`);
  }

  if (!info.found) {
    console.log("STATUS=PLUGIN_ONLY_NO_APP (Antigravity installation not found; specify --app-dir <path>)");
    return;
  }

  const activeAssetsDir = core.resolveAssetsDir(path.join(installedPluginDir, "assets")) || assetsDir;
  core.syncUserDataMirror(activeAssetsDir);
  if (opts.withPreset) {
    try {
      const presetMod = require("./apply-preset.js");
      const presetRes = presetMod.applyPreset({});
      console.log(`PRESET_STATUS=${presetRes.status}`);
    } catch (err) {
      console.log(`PRESET_STATUS=ERROR:${err && err.message ? err.message : "unknown"}`);
    }
  }
  const distInApp = path.join(info.appDir, "dist");
  const hasRudexApp = fs.existsSync(path.join(info.appDir, "rudex-patch-meta.json"));
  // Case A: resources/app already unpacked (with Rudex — including staged before first restart while app.asar is locked — or prior standalone install)
  if ((!fs.existsSync(info.asarPath) || hasRudexApp) && fs.existsSync(path.join(distInApp, "preload.js"))) {
    const res = core.patchDistDir(distInApp, activeAssetsDir);
    if (!res.ok) {
      console.log(`STATUS=${res.status}`);
      process.exit(1);
    }
    console.log(`OVERLAY=${res.overlay}`);
    console.log(`PRELOAD=${res.preload}`);
    if (hasRudexApp && fs.existsSync(info.asarPath)) {
      console.log("RUDEX_PENDING_RESTART=YES");
    }
    console.log("STATUS=ACTIVATED");
    return;
  }

  // Case B: standalone install from resources/app.asar
  if (!fs.existsSync(info.asarPath)) {
    console.log("STATUS=NO_ASAR_OR_APP");
    process.exit(1);
  }

  const stagingDir = path.join(info.resourcesDir, ".custom-splash-staging");
  if (fs.existsSync(stagingDir)) fs.rmSync(stagingDir, { recursive: true, force: true });
  core.unpackAsar(info.asarPath, stagingDir);

  const stDist = path.join(stagingDir, "dist");
  const patchRes = core.patchDistDir(stDist, activeAssetsDir);
  if (!patchRes.ok) {
    try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch (_) {}
    console.log(`STATUS=${patchRes.status}`);
    process.exit(1);
  }

  let appVer = info.appVersion || "unknown";
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(stagingDir, "package.json"), "utf8"));
    if (pkg && pkg.version) appVer = String(pkg.version);
  } catch (_) {}

  const asarHash = core.hashFileSha256(info.asarPath);
  const backupPath = path.join(info.resourcesDir, `app.asar.orig-${appVer}`);
  fs.writeFileSync(
    path.join(stagingDir, core.META_FILENAME),
    JSON.stringify(
      {
        version: "1.0.0",
        appVersion: appVer,
        sourceAsarHash: asarHash,
        installedAt: new Date().toISOString(),
      },
      null,
      2
    ) + "\n",
    "utf8"
  );

  // Try live atomic activation (works if Antigravity isn't locking app.asar)
  try {
    if (!fs.existsSync(backupPath)) {
      fs.renameSync(info.asarPath, backupPath);
    } else {
      fs.unlinkSync(info.asarPath);
    }
    if (fs.existsSync(info.appDir)) fs.rmSync(info.appDir, { recursive: true, force: true });
    fs.renameSync(stagingDir, info.appDir);
    console.log(`OVERLAY=${patchRes.overlay}`);
    console.log(`PRELOAD=${patchRes.preload}`);
    console.log("STATUS=ACTIVATED");
  } catch (_lockErr) {
    if (process.platform === "win32") {
      const actPath = writeWindowsActivator(info, stagingDir, backupPath);
      console.log(`ACTIVATOR_PATH=${actPath}`);
      console.log("STATUS=LOCKED_NEEDS_ACTIVATOR");
    } else {
      console.log("STATUS=LOCKED_RETRY_AFTER_CLOSING_APP");
      process.exit(2);
    }
  }
}

run();
