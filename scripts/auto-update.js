#!/usr/bin/env node
"use strict";
process.noAsar = true;

const fs = require("fs");
const path = require("path");
const https = require("https");
const vm = require("vm");
const Module = require("module");
const core = require("./splash-core.js");

const REPO_OWNER = "dwbidwbitlurp-wq";
const REPO_NAME = "antigravity-custom-splash";
const REPO_BRANCH = "main";
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours
const ERROR_RETRY_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes after transient network error
const REQUEST_TIMEOUT_MS = 10000;
const LOCK_STALE_MS = 5 * 60 * 1000;

const MANAGED_FILES = [
  "plugin.json",
  "assets/newchat-bg.js",
  "assets/loadingOverlay.patched.js",
  "assets/splash.html",
  "assets/logo.svg",
  "presets/winter-dark-claude.json",
  "scripts/splash-core.js",
  "scripts/install.js",
  "scripts/apply.js",
  "scripts/apply-preset.js",
  "scripts/custom-splash-hook.js",
  "scripts/custom-splash-mcp.js",
  "scripts/auto-update.js",
  "scripts/uninstall.js",
  "skills/custom-splash/SKILL.md",
];

function getPluginDir() {
  const localRoot = path.resolve(__dirname, "..");
  if (fs.existsSync(path.join(localRoot, "plugin.json"))) {
    return localRoot;
  }
  return path.join(core.getPluginsBaseDir(), "custom-splash");
}

function getStatePath() {
  return path.join(core.getUserDataDir(), "custom-splash", "update-state.json");
}

function getLockPath() {
  return path.join(core.getUserDataDir(), "custom-splash", ".auto-update.lock");
}

function readState() {
  try {
    const p = getStatePath();
    if (!fs.existsSync(p)) return {};
    const parsed = JSON.parse(fs.readFileSync(p, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

function writeState(next) {
  try {
    const p = getStatePath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const tmp = `${p}.tmp.${process.pid}`;
    const raw = JSON.stringify(next, null, 2) + "\n";
    fs.writeFileSync(tmp, raw, "utf8");
    try {
      fs.renameSync(tmp, p);
    } catch (_) {
      fs.writeFileSync(p, raw, "utf8");
      try { fs.unlinkSync(tmp); } catch (_u) {}
    }
  } catch (_) {}
}

function isAutoUpdateDisabled(state) {
  if (process.env.AGY_CUSTOM_SPLASH_NO_AUTO_UPDATE === "1") return true;
  if (state && state.autoUpdate === false) return true;
  return false;
}

function shouldCheckNow(state, force) {
  if (force) return true;
  if (isAutoUpdateDisabled(state)) return false;
  const last = Number(state && state.lastCheckAt) || 0;
  const hasErr = Boolean(state && state.lastError);
  const interval = hasErr ? ERROR_RETRY_INTERVAL_MS : CHECK_INTERVAL_MS;
  return Date.now() - last >= interval;
}

function acquireLock() {
  const lockPath = getLockPath();
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      fs.mkdirSync(path.dirname(lockPath), { recursive: true });
      fs.writeFileSync(lockPath, String(process.pid), { flag: "wx" });
      return true;
    } catch (err) {
      if (!err || err.code !== "EEXIST") return false;
      try {
        const st = fs.statSync(lockPath);
        if (Date.now() - st.mtimeMs < LOCK_STALE_MS) return false;
        fs.unlinkSync(lockPath);
      } catch (_) {
        return false;
      }
    }
  }
  return false;
}

function releaseLock() {
  try {
    const lockPath = getLockPath();
    if (!fs.existsSync(lockPath)) return;
    const owner = fs.readFileSync(lockPath, "utf8").trim();
    if (owner === String(process.pid)) {
      fs.unlinkSync(lockPath);
    }
  } catch (_) {}
}

function httpsGetText(url, headers = {}, redirectsLeft = 4) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(val);
    };
    let req;
    try {
      if (!/^https:\/\//i.test(String(url || ""))) {
        finish(new Error(`Refusing non-HTTPS URL: ${String(url).slice(0, 60)}`));
        return;
      }
      req = https.get(
        url,
        {
          headers: {
            "User-Agent": "antigravity-custom-splash-updater/2.2",
            ...headers,
          },
          timeout: REQUEST_TIMEOUT_MS,
        },
        (res) => {
          const code = res.statusCode || 0;
          if ((code === 301 || code === 302 || code === 307 || code === 308) && res.headers.location && redirectsLeft > 0) {
            res.resume();
            try {
              const nextUrl = new URL(res.headers.location, url).toString();
              if (!/^https:\/\//i.test(nextUrl)) {
                finish(new Error(`Refusing non-HTTPS redirect: ${nextUrl.slice(0, 60)}`));
                return;
              }
              httpsGetText(nextUrl, headers, redirectsLeft - 1).then((v) => finish(null, v), (e) => finish(e));
            } catch (uErr) {
              finish(uErr);
            }
            return;
          }
          if (code !== 200) {
            res.resume();
            finish(new Error(`HTTP ${code} for ${url}`));
            return;
          }
          const chunks = [];
          let total = 0;
          res.on("error", (rErr) => finish(rErr));
          res.on("data", (chunk) => {
            total += chunk.length;
            if (total > 8 * 1024 * 1024) {
              req.destroy(new Error("Response too large"));
              finish(new Error("Response too large"));
              return;
            }
            chunks.push(chunk);
          });
          res.on("close", () => {
            if (!settled && res.complete === false) {
              finish(new Error(`Truncated response for ${url}`));
            }
          });
          res.on("end", () => {
            if (res.complete === false) {
              finish(new Error(`Incomplete response for ${url}`));
              return;
            }
            finish(null, Buffer.concat(chunks).toString("utf8"));
          });
        }
      );
      req.on("timeout", () => req.destroy(new Error(`Timeout for ${url}`)));
      req.on("error", (e) => finish(e));
    } catch (syncErr) {
      finish(syncErr);
    }
  });
}

async function fetchLatestSha() {
  const url = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/commits/${REPO_BRANCH}`;
  const raw = (await httpsGetText(url, { Accept: "application/vnd.github.sha" })).trim();
  if (!/^[0-9a-f]{40}$/i.test(raw)) {
    throw new Error(`Unexpected SHA response: ${raw.slice(0, 40)}`);
  }
  return raw.toLowerCase();
}

function validateFileContent(relPath, content) {
  if (typeof content !== "string" || content.length < 16) {
    throw new Error(`Empty or truncated file: ${relPath}`);
  }
  if (/^\s*(?:<!doctype\s+html|<html\b)/i.test(content) && !relPath.endsWith(".html")) {
    throw new Error(`Unexpected HTML response for ${relPath}`);
  }
  if (relPath.endsWith(".js")) {
    const normalized = content.replace(/^#![^\r\n]*\r?\n/, "");
    new vm.Script(Module.wrap(normalized), { filename: relPath });
  } else if (relPath.endsWith(".json")) {
    const parsed = JSON.parse(content);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error(`Invalid JSON object for ${relPath}`);
    }
    if (relPath === "plugin.json" && (!parsed.name || !parsed.version)) {
      throw new Error("Invalid plugin.json metadata");
    }
  }
  if (relPath === "assets/newchat-bg.js") {
    if (!content.includes(core.PRELOAD_START) || !content.includes(core.PRELOAD_END)) {
      throw new Error("Missing newchat-bg markers");
    }
  }
  if (relPath === "assets/loadingOverlay.patched.js") {
    if (!content.includes(core.OVERLAY_MARKER) || !content.includes("attachLoadingOverlay")) {
      throw new Error("Missing loadingOverlay marker");
    }
  }
  if (relPath === "assets/splash.html") {
    if ((!content.includes("<html") && !content.includes("<!DOCTYPE")) || !content.includes("canvas")) {
      throw new Error("Invalid splash.html");
    }
  }
}

function atomicWriteFile(destPath, content) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const tmp = `${destPath}.upd.${process.pid}`;
  fs.writeFileSync(tmp, content, "utf8");
  try {
    fs.renameSync(tmp, destPath);
  } catch (renameErr) {
    try {
      fs.writeFileSync(destPath, content, "utf8");
    } catch (writeErr) {
      try { fs.unlinkSync(tmp); } catch (_) {}
      throw writeErr || renameErr;
    }
    try { fs.unlinkSync(tmp); } catch (_) {}
  }
}

function loadFreshCore(pluginDir) {
  try {
    const corePath = path.join(pluginDir, "scripts", "splash-core.js");
    if (fs.existsSync(corePath)) {
      const resolved = require.resolve(corePath);
      delete require.cache[resolved];
      const fresh = require(resolved);
      if (fresh && typeof fresh.patchDistDir === "function") return fresh;
    }
  } catch (_) {}
  return core;
}

function syncDistAfterUpdate(pluginDir) {
  const assetsDir = path.join(pluginDir, "assets");
  if (!fs.existsSync(assetsDir)) return { patched: false };
  const activeCore = loadFreshCore(pluginDir);
  activeCore.syncUserDataMirror(assetsDir);

  let patched = false;
  for (const resDir of activeCore.getCandidateResourcesDirs()) {
    const distDir = path.join(resDir, "app", "dist");
    if (
      !fs.existsSync(path.join(distDir, "loadingOverlay.js")) ||
      !fs.existsSync(path.join(distDir, "preload.js"))
    ) {
      continue;
    }
    if (!activeCore.isDistSynced(assetsDir, distDir)) {
      const res = activeCore.patchDistDir(distDir, assetsDir);
      if (res && res.ok && (res.overlay === "PATCHED" || res.preload === "PATCHED")) {
        patched = true;
      }
    }
    break;
  }
  return { patched };
}

async function checkAndUpdate(options = {}) {
  const force = Boolean(options.force);
  const dryRun = Boolean(options.dryRun);
  const state = readState();

  if (!force && isAutoUpdateDisabled(state)) {
    return { status: "SKIPPED_DISABLED", lastSha: state.lastSha || "" };
  }
  if (!shouldCheckNow(state, force)) {
    return { status: "SKIPPED_INTERVAL", lastSha: state.lastSha || "" };
  }
  if (!acquireLock()) {
    return { status: "SKIPPED_LOCKED", lastSha: state.lastSha || "" };
  }

  try {
    const now = Date.now();
    const remoteSha = await fetchLatestSha();

    if (!force && state.lastSha && state.lastSha === remoteSha) {
      const syncRes = dryRun ? { patched: false } : syncDistAfterUpdate(getPluginDir());
      writeState({ ...state, lastCheckAt: now, lastError: "" });
      return { status: "UP_TO_DATE", sha: remoteSha, distPatched: syncRes.patched };
    }

    const pluginDir = getPluginDir();
    const downloaded = new Map();
    let changedCount = 0;

    for (const rel of MANAGED_FILES) {
      const url = `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${remoteSha}/${rel}`;
      const content = await httpsGetText(url);
      validateFileContent(rel, content);
      const localPath = path.join(pluginDir, rel);
      const localContent = fs.existsSync(localPath) ? fs.readFileSync(localPath, "utf8") : null;
      if (localContent !== content) {
        changedCount += 1;
        downloaded.set(rel, content);
      }
    }

    // Download static anim-frames.js only if missing locally
    const animPath = path.join(pluginDir, "assets", "anim-frames.js");
    if (!fs.existsSync(animPath)) {
      const animUrl = `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${remoteSha}/assets/anim-frames.js`;
      const animContent = await httpsGetText(animUrl);
      validateFileContent("assets/anim-frames.js", animContent);
      downloaded.set("assets/anim-frames.js", animContent);
      changedCount += 1;
    }

    if (dryRun) {
      return {
        status: changedCount > 0 ? "UPDATE_AVAILABLE" : "UP_TO_DATE",
        sha: remoteSha,
        changedFiles: Array.from(downloaded.keys()),
      };
    }

    if (changedCount === 0) {
      const syncRes = syncDistAfterUpdate(pluginDir);
      writeState({ ...state, lastCheckAt: now, lastSha: remoteSha, lastError: "" });
      return { status: "UP_TO_DATE", sha: remoteSha, distPatched: syncRes.patched };
    }

    // Commit all validated files atomically
    for (const [rel, content] of downloaded.entries()) {
      const destPath = path.join(pluginDir, rel);
      atomicWriteFile(destPath, content);
      if (process.platform !== "win32" && rel.startsWith("scripts/")) {
        try { fs.chmodSync(destPath, 0o755); } catch (_) {}
      }
    }

    const syncRes = syncDistAfterUpdate(pluginDir);
    writeState({
      ...state,
      lastCheckAt: now,
      lastSha: remoteSha,
      lastUpdatedAt: now,
      lastChangedCount: changedCount,
      lastError: "",
    });
    return {
      status: "UPDATED",
      sha: remoteSha,
      changedCount,
      distPatched: syncRes.patched,
    };
  } catch (err) {
    writeState({
      ...state,
      lastCheckAt: Date.now(),
      lastError: err && err.message ? String(err.message).slice(0, 180) : "Unknown error",
    });
    return { status: "ERROR", error: err && err.message ? err.message : String(err) };
  } finally {
    releaseLock();
  }
}

module.exports = {
  CHECK_INTERVAL_MS,
  MANAGED_FILES,
  checkAndUpdate,
  readState,
  shouldCheckNow,
  isAutoUpdateDisabled,
};

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes("--status")) {
    const st = readState();
    console.log(JSON.stringify({
      autoUpdateEnabled: !isAutoUpdateDisabled(st),
      lastSha: st.lastSha || null,
      lastCheckAt: st.lastCheckAt ? new Date(st.lastCheckAt).toISOString() : null,
      lastUpdatedAt: st.lastUpdatedAt ? new Date(st.lastUpdatedAt).toISOString() : null,
      lastError: st.lastError || null,
    }, null, 2));
    process.exit(0);
  }
  const force = args.includes("--force");
  const dryRun = args.includes("--dry-run");
  const quiet = args.includes("--quiet");
  checkAndUpdate({ force, dryRun })
    .then((res) => {
      if (!quiet) console.log(JSON.stringify(res));
      process.exit(0);
    })
    .catch((err) => {
      if (!quiet) console.error(err && err.message ? err.message : String(err));
      process.exit(0);
    });
}
