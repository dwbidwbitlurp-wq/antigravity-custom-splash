"use strict";
process.noAsar = true;

const fs = require("fs");
const os = require("os");
const path = require("path");

const OVERLAY_MARKER = "AGY_CUSTOM_SPLASH_OVERLAY";
const PRELOAD_START = "// === AGY_NEWCHAT_BG_START ===";
const PRELOAD_END = "// === AGY_NEWCHAT_BG_END ===";
const META_FILENAME = ".custom-splash-meta.json";

const RUDEX_MENDEL_BUG_RE =
  /(function patchMendelVoiceExperimentsPayload\([^)]*\)\s*\{[\s\S]{0,700}?)const origCfg = payload\.experimentConfig && typeof payload\.experimentConfig === "object"\r?\n(\s*)\? payload\.experimentConfig\r?\n\s*: \{\};\r?\n\s*const origList = Array\.isArray\(origCfg\.experiments\) \? origCfg\.experiments : \[\];\r?\n\s*let changed = !payload\.experimentConfig \|\| !Array\.isArray\(origCfg\.experiments\);/;

const RUDEX_SIDEBAR_CAP_A =
  "if (rect.left <= 16 && rect.width >= 150 && rect.width <= 380 && rect.height >= vh * 0.65) {";
const RUDEX_SIDEBAR_CAP_A_FIX =
  "if (rect.left <= 16 && rect.width >= 150 && rect.width <= Math.max(420, Math.min(760, Math.round(vw * 0.48))) && rect.height >= vh * 0.65 && !(rect.width > 380 && typeof el.querySelector === \"function\" && el.querySelector('[data-testid=\"conversation-view\"], [data-rudex-theme-composer=\"1\"]'))) {";
const RUDEX_SIDEBAR_CAP_B =
  "if (r.left <= 20 && r.width >= 140 && r.width <= 400 && r.height >= vh * 0.50) {";
const RUDEX_SIDEBAR_CAP_B_FIX =
  "if (r.left <= 20 && r.width >= 140 && r.width <= Math.max(420, Math.min(760, Math.round(vw * 0.48))) && r.height >= vh * 0.50 && !(r.width > 400 && typeof hitEl.querySelector === \"function\" && hitEl.querySelector('[data-testid=\"conversation-view\"], [data-rudex-theme-composer=\"1\"]'))) {";
const RUDEX_SIDEBAR_CAP_C =
  "if (fr.left <= 20 && fr.width <= 400 && fr.height >= vh * 0.50) return;";
const RUDEX_SIDEBAR_CAP_C_FIX =
  "if (fr.left <= 20 && fr.width <= Math.max(420, Math.min(760, Math.round(vw * 0.48))) && fr.height >= vh * 0.50 && !(fr.width > 400 && typeof node.querySelector === \"function\" && node.querySelector('[data-testid=\"conversation-view\"], [data-rudex-theme-composer=\"1\"]'))) return;";

function healRudexMendelEmptyGuard(code) {
  if (typeof code !== "string") return code;
  let out = code;
  if (out.indexOf("patchMendelVoiceExperimentsPayload") !== -1) {
    out = out.replace(
      RUDEX_MENDEL_BUG_RE,
      (_, head, indent) =>
        `${head}const origCfg = payload.experimentConfig && typeof payload.experimentConfig === "object"\n` +
        `${indent}? payload.experimentConfig\n` +
        `${indent}: null;\n` +
        `${indent.slice(0, Math.max(0, indent.length - 2))}const origList = origCfg && Array.isArray(origCfg.experiments) ? origCfg.experiments : null;\n` +
        `${indent.slice(0, Math.max(0, indent.length - 2))}if (!origList || origList.length === 0) {\n` +
        `${indent}return { patched: false, payload };\n` +
        `${indent.slice(0, Math.max(0, indent.length - 2))}}\n` +
        `${indent.slice(0, Math.max(0, indent.length - 2))}let changed = false;`
    );
  }
  if (out.indexOf(RUDEX_SIDEBAR_CAP_A) !== -1) {
    out = out.split(RUDEX_SIDEBAR_CAP_A).join(RUDEX_SIDEBAR_CAP_A_FIX);
  }
  if (out.indexOf(RUDEX_SIDEBAR_CAP_B) !== -1) {
    out = out.split(RUDEX_SIDEBAR_CAP_B).join(RUDEX_SIDEBAR_CAP_B_FIX);
  }
  if (out.indexOf(RUDEX_SIDEBAR_CAP_C) !== -1) {
    out = out.split(RUDEX_SIDEBAR_CAP_C).join(RUDEX_SIDEBAR_CAP_C_FIX);
  }
  return out;
}

function needsRudexMendelHeal(code) {
  if (typeof code !== "string") return false;
  if (code.indexOf("patchMendelVoiceExperimentsPayload") !== -1 && RUDEX_MENDEL_BUG_RE.test(code)) {
    return true;
  }
  if (
    code.indexOf(RUDEX_SIDEBAR_CAP_A) !== -1 ||
    code.indexOf(RUDEX_SIDEBAR_CAP_B) !== -1 ||
    code.indexOf(RUDEX_SIDEBAR_CAP_C) !== -1
  ) {
    return true;
  }
  return false;
}

let _vm = null;
let _module = null;
let _crypto = null;
let _cp = null;

function getVm() {
  if (!_vm) _vm = require("vm");
  return _vm;
}
function getModule() {
  if (!_module) _module = require("module");
  return _module;
}
function getCrypto() {
  if (!_crypto) _crypto = require("crypto");
  return _crypto;
}
function getChildProcess() {
  if (!_cp) _cp = require("child_process");
  return _cp;
}

function getPluginsBaseDir() {
  return path.join(os.homedir(), ".gemini", "config", "plugins");
}

function getUserDataDir() {
  if (process.env.AGY_CUSTOM_SPLASH_USER_DATA && process.env.AGY_CUSTOM_SPLASH_USER_DATA.trim()) {
    return path.resolve(process.env.AGY_CUSTOM_SPLASH_USER_DATA.trim());
  }
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "Antigravity");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "Antigravity");
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "Antigravity");
}

function resolveAssetsDir(explicitDir) {
  const candidates = [
    explicitDir,
    process.env.AGY_CUSTOM_SPLASH_ASSETS_DIR,
    path.resolve(__dirname, "..", "assets"),
    path.join(getPluginsBaseDir(), "custom-splash", "assets"),
    process.env.AGY_CUSTOM_SPLASH_DIR,
    path.join(getUserDataDir(), "custom-splash"),
  ].filter(Boolean);

  for (const raw of candidates) {
    const dir = path.resolve(raw);
    if (
      fs.existsSync(path.join(dir, "loadingOverlay.patched.js")) &&
      fs.existsSync(path.join(dir, "newchat-bg.js")) &&
      fs.existsSync(path.join(dir, "splash.html"))
    ) {
      return dir;
    }
  }
  return null;
}

function getCandidateResourcesDirs(explicitResDir) {
  const homeDir = os.homedir();
  const localApp = process.env.LOCALAPPDATA || path.join(homeDir, "AppData", "Local");
  const progFiles = process.env.ProgramFiles || "C:\\Program Files";

  const expanded = [];
  for (const raw of [
    explicitResDir,
    process.env.ANTIGRAVITY_RESOURCES_DIR,
  ].filter(Boolean)) {
    const r = path.resolve(raw);
    expanded.push(r, path.join(r, "resources"), path.join(r, "Contents", "Resources"));
  }

  const defaults =
    process.platform === "win32"
      ? [
          path.join(localApp, "Programs", "antigravity", "resources"),
          path.join(localApp, "Programs", "Antigravity", "resources"),
          path.join(progFiles, "Antigravity", "resources"),
          path.join(progFiles, "antigravity", "resources"),
        ]
      : process.platform === "darwin"
        ? [
            "/Applications/Antigravity.app/Contents/Resources",
            path.join(homeDir, "Applications", "Antigravity.app", "Contents", "Resources"),
          ]
        : [
            "/usr/share/antigravity/resources",
            "/opt/Antigravity/resources",
            "/opt/antigravity/resources",
            path.join(homeDir, ".local", "share", "antigravity", "resources"),
          ];

  const seen = new Set();
  const out = [];
  for (const item of [...expanded, ...defaults]) {
    if (!item) continue;
    const resolved = path.resolve(item);
    if (!seen.has(resolved)) {
      seen.add(resolved);
      out.push(resolved);
    }
  }
  return out;
}

function detectAntigravity(options = {}) {
  const candidates = getCandidateResourcesDirs(options.resDir || options.appDir);
  for (const resDir of candidates) {
    if (!fs.existsSync(resDir)) continue;
    const asarPath = path.join(resDir, "app.asar");
    const appDir = path.join(resDir, "app");
    if (!fs.existsSync(asarPath) && !fs.existsSync(appDir)) continue;

    const rootDir = path.dirname(resDir);
    let exePath = "";
    if (process.platform === "win32") {
      for (const name of ["Antigravity.exe", "antigravity.exe"]) {
        const p = path.join(rootDir, name);
        if (fs.existsSync(p)) {
          exePath = p;
          break;
        }
      }
    } else if (process.platform === "darwin") {
      const macosDir = path.join(rootDir, "MacOS");
      for (const name of ["Antigravity", "Google Antigravity"]) {
        const p = path.join(macosDir, name);
        if (fs.existsSync(p)) {
          exePath = p;
          break;
        }
      }
    } else {
      for (const p of [
        path.join(rootDir, "antigravity"),
        path.join(rootDir, "Antigravity"),
        "/usr/bin/antigravity",
      ]) {
        if (fs.existsSync(p)) {
          exePath = p;
          break;
        }
      }
    }

    let appVersion = "unknown";
    for (const vp of [path.join(rootDir, "version"), path.join(resDir, "version")]) {
      if (fs.existsSync(vp)) {
        try {
          const txt = fs.readFileSync(vp, "utf8").trim().split(/\s+/)[0];
          if (txt) {
            appVersion = txt;
            break;
          }
        } catch (_) {}
      }
    }
    if (appVersion === "unknown" && fs.existsSync(path.join(appDir, "package.json"))) {
      try {
        const pkg = JSON.parse(fs.readFileSync(path.join(appDir, "package.json"), "utf8"));
        if (pkg && pkg.version) appVersion = String(pkg.version);
      } catch (_) {}
    }

    let backups = [];
    try {
      backups = fs
        .readdirSync(resDir)
        .filter((f) => f.startsWith("app.asar.orig-"))
        .map((name) => path.join(resDir, name));
    } catch (_) {}

    return {
      found: true,
      resourcesDir: resDir,
      rootDir,
      asarPath,
      appDir,
      exePath,
      appVersion,
      backups,
    };
  }
  return {
    found: false,
    resourcesDir: "",
    rootDir: "",
    asarPath: "",
    appDir: "",
    exePath: "",
    appVersion: "",
    backups: [],
  };
}

function hasSystemNode() {
  try {
    const cmd = process.platform === "win32" ? "where.exe" : "which";
    const res = getChildProcess().spawnSync(cmd, ["node"], { stdio: "ignore", windowsHide: true });
    return res.status === 0;
  } catch (_) {
    return false;
  }
}

function validateCommonJs(code, filename) {
  const vm = getVm();
  const Module = getModule();
  new vm.Script(Module.wrap(code), { filename });
}

function writeFileAtomic(targetPath, content) {
  const dir = path.dirname(targetPath);
  const base = path.basename(targetPath);
  const tmpPath = path.join(
    dir,
    `.${base}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  );
  fs.writeFileSync(tmpPath, content, "utf8");
  try {
    fs.renameSync(tmpPath, targetPath);
  } catch (renameErr) {
    try {
      fs.writeFileSync(targetPath, content, "utf8");
    } catch (writeErr) {
      try { fs.unlinkSync(tmpPath); } catch (_) {}
      throw writeErr || renameErr;
    }
    try { fs.unlinkSync(tmpPath); } catch (_) {}
  }
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (pid === process.pid) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === "EPERM");
  }
}

function acquireLock(lockPath, staleMs = 15000) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = fs.openSync(lockPath, "wx");
      try {
        fs.writeFileSync(fd, String(process.pid));
      } finally {
        fs.closeSync(fd);
      }
      return true;
    } catch (err) {
      if (!err || err.code !== "EEXIST") return false;
      try {
        const st = fs.statSync(lockPath);
        let ownerPid = 0;
        try {
          ownerPid = parseInt(fs.readFileSync(lockPath, "utf8").trim(), 10) || 0;
        } catch (_) {}
        const ageMs = Date.now() - (st.mtimeMs || 0);
        const ownerDead = ownerPid > 0 && !isPidAlive(ownerPid);
        if (ownerDead || ageMs > staleMs) {
          fs.unlinkSync(lockPath);
          continue;
        }
      } catch (_) {
        continue;
      }
      return false;
    }
  }
  return false;
}

function releaseLockSafe(lockPath) {
  try {
    if (!fs.existsSync(lockPath)) return;
    const owner = fs.readFileSync(lockPath, "utf8").trim();
    if (!owner || owner === String(process.pid)) {
      fs.unlinkSync(lockPath);
    }
  } catch (_) {}
}

function isPreloadTailSynced(preloadPath, expectedSnippetBuf) {
  const fd = fs.openSync(preloadPath, "r");
  try {
    const st = fs.fstatSync(fd);
    const readLen = Math.min(st.size, expectedSnippetBuf.length + 128);
    if (readLen < expectedSnippetBuf.length) return false;
    const buf = Buffer.allocUnsafe(readLen);
    const bytesRead = fs.readSync(fd, buf, 0, readLen, st.size - readLen);
    const slice = bytesRead === readLen ? buf : buf.subarray(0, bytesRead);
    const idx = slice.lastIndexOf(expectedSnippetBuf);
    if (idx === -1) return false;
    return slice.subarray(idx + expectedSnippetBuf.length).toString("utf8").trim().length === 0;
  } finally {
    fs.closeSync(fd);
  }
}

function isDistSynced(assetsDir, distDir) {
  const srcOverlayPath = path.join(assetsDir, "loadingOverlay.patched.js");
  const dstOverlayPath = path.join(distDir, "loadingOverlay.js");
  const srcNewchatPath = path.join(assetsDir, "newchat-bg.js");
  const dstPreloadPath = path.join(distDir, "preload.js");
  const splashHtmlPath = path.join(assetsDir, "splash.html");

  if (
    !fs.existsSync(srcOverlayPath) ||
    !fs.existsSync(srcNewchatPath) ||
    !fs.existsSync(splashHtmlPath) ||
    !fs.existsSync(dstOverlayPath) ||
    !fs.existsSync(dstPreloadPath)
  ) {
    return true;
  }

  const srcStat = fs.statSync(srcOverlayPath);
  const dstStat = fs.statSync(dstOverlayPath);
  if (srcStat.size !== dstStat.size) return false;
  if (!fs.readFileSync(srcOverlayPath).equals(fs.readFileSync(dstOverlayPath))) return false;

  const snippet = fs.readFileSync(srcNewchatPath, "utf8").trim();
  if (!snippet) return true;
  if (!isPreloadTailSynced(dstPreloadPath, Buffer.from(snippet, "utf8"))) return false;
  try {
    const curPre = fs.readFileSync(dstPreloadPath, "utf8");
    if (needsRudexMendelHeal(curPre)) return false;
  } catch (_) {}
  return true;
}

function readExactSync(fd, length, position) {
  const buf = Buffer.allocUnsafe(length);
  let total = 0;
  while (total < length) {
    const n = fs.readSync(fd, buf, total, length - total, position + total);
    if (n <= 0) break;
    total += n;
  }
  return total === length ? buf : buf.subarray(0, total);
}

function unpackAsar(asarPath, outDir) {
  const fd = fs.openSync(asarPath, "r");
  try {
    const pre = readExactSync(fd, 16, 0);
    if (pre.length < 16) throw new Error(`Corrupted ASAR header: ${asarPath}`);
    const headerSize = pre.readUInt32LE(4);
    const jsonSize = pre.readUInt32LE(12);
    if (!headerSize || !jsonSize || jsonSize > 64 * 1024 * 1024) {
      throw new Error(`Invalid ASAR header sizes (${headerSize}/${jsonSize})`);
    }
    const headerBuf = readExactSync(fd, jsonSize, 16);
    const headerJson = JSON.parse(headerBuf.toString("utf8"));
    const dataOffset = 8 + headerSize;
    const resolvedOut = path.resolve(outDir);
    fs.mkdirSync(resolvedOut, { recursive: true });

    let fileCount = 0;
    const walk = (node, relDir) => {
      if (!node || typeof node.files !== "object") return;
      for (const [name, entry] of Object.entries(node.files)) {
        if (!name || name === "." || name === "..") continue;
        const target = path.resolve(resolvedOut, relDir, name);
        if (target !== resolvedOut && !target.startsWith(resolvedOut + path.sep)) {
          throw new Error(`Unsafe ASAR path traversal blocked: ${relDir}/${name}`);
        }
        if (entry && entry.files) {
          fs.mkdirSync(target, { recursive: true });
          walk(entry, path.join(relDir, name));
        } else if (entry && entry.link) {
          fs.mkdirSync(path.dirname(target), { recursive: true });
          try {
            if (fs.existsSync(target)) fs.rmSync(target, { recursive: true, force: true });
            fs.symlinkSync(entry.link, target);
          } catch (_) {}
        } else if (entry && typeof entry.size === "number") {
          fs.mkdirSync(path.dirname(target), { recursive: true });
          if (entry.unpacked) {
            const unpackedSrc = path.join(asarPath + ".unpacked", relDir, name);
            if (fs.existsSync(unpackedSrc)) fs.copyFileSync(unpackedSrc, target);
          } else {
            const offset = parseInt(String(entry.offset || "0"), 10);
            const size = entry.size;
            if (size === 0) {
              fs.writeFileSync(target, Buffer.alloc(0));
            } else {
              fs.writeFileSync(target, readExactSync(fd, size, dataOffset + offset));
            }
          }
          if (entry.executable && process.platform !== "win32") {
            try { fs.chmodSync(target, 0o755); } catch (_) {}
          }
          fileCount += 1;
        }
      }
    };
    walk(headerJson, "");
    return fileCount;
  } finally {
    fs.closeSync(fd);
  }
}

function hashFileSha256(filePath) {
  const hash = getCrypto().createHash("sha256");
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.allocUnsafe(256 * 1024);
    while (true) {
      const n = fs.readSync(fd, buf, 0, buf.length, null);
      if (n <= 0) break;
      hash.update(n === buf.length ? buf : buf.subarray(0, n));
    }
    return hash.digest("hex");
  } finally {
    fs.closeSync(fd);
  }
}

function copyDirRecursiveSync(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name);
    const dst = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursiveSync(src, dst);
    } else if (entry.isFile()) {
      fs.copyFileSync(src, dst);
    }
  }
}

function syncUserDataMirror(assetsDir) {
  try {
    const mirrorDir = path.join(getUserDataDir(), "custom-splash");
    if (!assetsDir || path.resolve(assetsDir) === path.resolve(mirrorDir)) return false;
    if (!fs.existsSync(mirrorDir)) return false;
    const files = ["splash.html", "newchat-bg.js", "loadingOverlay.patched.js", "anim-frames.js"];
    let updated = false;
    for (const name of files) {
      const src = path.join(assetsDir, name);
      const dst = path.join(mirrorDir, name);
      if (!fs.existsSync(src)) continue;
      let same = false;
      if (fs.existsSync(dst)) {
        const ss = fs.statSync(src);
        const ds = fs.statSync(dst);
        if (ss.size === ds.size) {
          same = name === "anim-frames.js" ? true : fs.readFileSync(src).equals(fs.readFileSync(dst));
        }
      }
      if (!same) {
        if (name === "anim-frames.js") {
          fs.copyFileSync(src, dst);
        } else {
          writeFileAtomic(dst, fs.readFileSync(src, "utf8"));
        }
        updated = true;
      }
    }
    return updated;
  } catch (_) {
    return false;
  }
}

function isRudexInstalled(resDir) {
  try {
    if (fs.existsSync(path.join(getPluginsBaseDir(), "rudex", "plugin.json"))) return true;
    if (resDir && fs.existsSync(path.join(resDir, "app", "rudex-patch-meta.json"))) return true;
  } catch (_) {}
  return false;
}

function patchDistDir(distDir, assetsDir) {
  const overlaySrcPath = path.join(assetsDir, "loadingOverlay.patched.js");
  const newchatSrcPath = path.join(assetsDir, "newchat-bg.js");
  const splashHtmlPath = path.join(assetsDir, "splash.html");

  if (!fs.existsSync(overlaySrcPath) || !fs.existsSync(newchatSrcPath) || !fs.existsSync(splashHtmlPath)) {
    return { ok: false, status: "MISSING_CUSTOM_ASSETS" };
  }

  const overlayPath = path.join(distDir, "loadingOverlay.js");
  const preloadPath = path.join(distDir, "preload.js");
  const utilsPath = path.join(distDir, "utils.js");

  if (!fs.existsSync(overlayPath) || !fs.existsSync(preloadPath)) {
    return { ok: false, status: "NO_APP_DIR" };
  }

  const lockPath = path.join(os.tmpdir(), "agy-custom-splash-apply.lock");
  if (!acquireLock(lockPath)) {
    return { ok: true, status: "LOCKED_BUSY", overlay: "SKIPPED", preload: "SKIPPED" };
  }

  try {
    const overlaySrc = fs.readFileSync(overlaySrcPath, "utf8");
    if (!overlaySrc.includes(OVERLAY_MARKER) || !overlaySrc.includes("attachLoadingOverlay")) {
      return { ok: false, status: "INVALID_OVERLAY_SOURCE" };
    }
    validateCommonJs(overlaySrc, overlayPath);

    const curOverlay = fs.readFileSync(overlayPath, "utf8");
    let overlayStatus = "ALREADY_OK";
    if (curOverlay !== overlaySrc) {
      if (curOverlay && !curOverlay.includes(OVERLAY_MARKER) && !curOverlay.includes("attachLoadingOverlay")) {
        return { ok: false, status: "UNEXPECTED_STOCK_OVERLAY" };
      }
      if (fs.existsSync(utilsPath) && !fs.readFileSync(utilsPath, "utf8").includes("attachLoadingOverlay")) {
        return { ok: false, status: "INCOMPATIBLE_UTILS_OVERLAY_CONTRACT" };
      }
      if (curOverlay && !curOverlay.includes(OVERLAY_MARKER)) {
        writeFileAtomic(overlayPath + ".orig-backup", curOverlay);
      }
      writeFileAtomic(overlayPath, overlaySrc);
      overlayStatus = "PATCHED";
    }

    const snippet = fs.readFileSync(newchatSrcPath, "utf8").trim();
    if (!snippet.includes(PRELOAD_START) || !snippet.includes(PRELOAD_END)) {
      return { ok: false, status: "INVALID_NEWCHAT_SOURCE" };
    }

    const curPre = fs.readFileSync(preloadPath, "utf8");
    const si = curPre.indexOf(PRELOAD_START);
    const ei = si !== -1 ? curPre.indexOf(PRELOAD_END, si) : -1;
    let basePre = curPre;
    if (si !== -1 && ei > si) {
      const before = curPre.slice(0, si).trimEnd();
      const after = curPre.slice(ei + PRELOAD_END.length).trim();
      basePre = after ? `${before}\n\n${after}` : before;
    }
    basePre = healRudexMendelEmptyGuard(basePre);
    const nextPre = basePre.trimEnd() + "\n\n" + snippet + "\n";

    let preloadStatus = "ALREADY_OK";
    if (curPre !== nextPre) {
      validateCommonJs(nextPre, preloadPath);
      writeFileAtomic(preloadPath, nextPre);
      preloadStatus = "PATCHED";
    }

    return { ok: true, status: "OK", overlay: overlayStatus, preload: preloadStatus };
  } finally {
    releaseLockSafe(lockPath);
  }
}

function stripNewchatFromPreload(preloadPath) {
  if (!fs.existsSync(preloadPath)) return false;
  const curPre = fs.readFileSync(preloadPath, "utf8");
  const si = curPre.indexOf(PRELOAD_START);
  const ei = si !== -1 ? curPre.indexOf(PRELOAD_END, si) : -1;
  if (si === -1 || ei <= si) return false;
  const before = curPre.slice(0, si).trimEnd();
  const after = curPre.slice(ei + PRELOAD_END.length).trim();
  const nextPre = (after ? `${before}\n\n${after}` : before) + "\n";
  validateCommonJs(nextPre, preloadPath);
  writeFileAtomic(preloadPath, nextPre);
  return true;
}

module.exports = {
  OVERLAY_MARKER,
  PRELOAD_START,
  PRELOAD_END,
  META_FILENAME,
  getPluginsBaseDir,
  getUserDataDir,
  resolveAssetsDir,
  getCandidateResourcesDirs,
  detectAntigravity,
  hasSystemNode,
  validateCommonJs,
  writeFileAtomic,
  isDistSynced,
  unpackAsar,
  hashFileSha256,
  copyDirRecursiveSync,
  syncUserDataMirror,
  isRudexInstalled,
  patchDistDir,
  stripNewchatFromPreload,
};
