"use strict";
process.noAsar = true;

const fs = require("fs");
const path = require("path");
let core = require("./splash-core.js");
let autoUpdate = null;
try { autoUpdate = require("./auto-update.js"); } catch (_) {}
let coreMtimeMs = 0;
try { coreMtimeMs = fs.statSync(path.join(__dirname, "splash-core.js")).mtimeMs || 0; } catch (_) {}

function reloadCoreIfUpdated() {
  try {
    const corePath = path.join(__dirname, "splash-core.js");
    const st = fs.statSync(corePath);
    const mt = st.mtimeMs || 0;
    if (mt && mt !== coreMtimeMs) {
      const resolved = require.resolve(corePath);
      delete require.cache[resolved];
      const fresh = require(resolved);
      if (fresh && typeof fresh.patchDistDir === "function") {
        core = fresh;
        coreMtimeMs = mt;
      }
    }
  } catch (_) {}
}

function reloadAutoUpdateModule() {
  try {
    const updPath = path.join(__dirname, "auto-update.js");
    if (fs.existsSync(updPath)) {
      const resolved = require.resolve(updPath);
      delete require.cache[resolved];
      const fresh = require(resolved);
      if (fresh && typeof fresh.checkAndUpdate === "function") {
        autoUpdate = fresh;
      }
    }
  } catch (_) {}
}

function syncIfNeeded() {
  try {
    reloadCoreIfUpdated();
    const assetsDir = core.resolveAssetsDir();
    if (!assetsDir) return;
    core.syncUserDataMirror(assetsDir);

    for (const resDir of core.getCandidateResourcesDirs()) {
      if (!fs.existsSync(resDir)) continue;
      const appDir = path.join(resDir, "app");
      const distDir = path.join(appDir, "dist");
      const asarPath = path.join(resDir, "app.asar");

      // Case 1: Unpacked resources/app exists (with Rudex or standalone) — keep dist synced immediately
      if (
        fs.existsSync(path.join(distDir, "loadingOverlay.js")) &&
        fs.existsSync(path.join(distDir, "preload.js"))
      ) {
        if (!core.isDistSynced(assetsDir, distDir)) {
          const patchRes = core.patchDistDir(distDir, assetsDir);
          if (patchRes && patchRes.status === "LOCKED_BUSY") {
            scheduleSync(1500);
          }
        }
        return;
      }

      // Case 2: Fresh app.asar update when Rudex is NOT installed — attempt safe standalone re-unpack
      if (fs.existsSync(asarPath) && !core.isRudexInstalled(resDir)) {
        const stagingDir = path.join(resDir, ".custom-splash-staging");
        try {
          if (fs.existsSync(stagingDir)) fs.rmSync(stagingDir, { recursive: true, force: true });
          core.unpackAsar(asarPath, stagingDir);
          const stDist = path.join(stagingDir, "dist");
          const patchRes = core.patchDistDir(stDist, assetsDir);
          if (patchRes && patchRes.ok) {
            const info = core.detectAntigravity({ resDir });
            const backupPath = path.join(resDir, `app.asar.orig-${info.appVersion || "auto"}`);
            try {
              if (!fs.existsSync(backupPath)) fs.renameSync(asarPath, backupPath);
              else fs.unlinkSync(asarPath);
              if (fs.existsSync(appDir)) fs.rmSync(appDir, { recursive: true, force: true });
              fs.renameSync(stagingDir, appDir);
            } catch (_) {
              // Locked while running; leave staged dir tidy and retry on next launch/hook
              try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch (_) {}
            }
          } else {
            try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch (_) {}
          }
        } catch (_) {
          try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch (_) {}
        }
        return;
      }
    }
  } catch (_) {}
}

// Watch only resourcesDir recursively on Windows/macOS so no OS handle locks resources/app renames
let resWatcher = null;
let watchedResDir = "";
let debounceTimer = null;
let pollTimer = null;
let updateBootTimer = null;
let updatePollTimer = null;

function scheduleSync(delayMs = 250) {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    syncIfNeeded();
  }, delayMs);
  if (debounceTimer.unref) debounceTimer.unref();
}

function refreshWatchers() {
  const resDir = core.getCandidateResourcesDirs().find((d) => fs.existsSync(d));
  if (!resDir || watchedResDir === resDir) return;

  if (resWatcher) {
    try { resWatcher.close(); } catch (_) {}
    resWatcher = null;
  }
  watchedResDir = resDir;
  try {
    resWatcher = fs.watch(resDir, { recursive: true }, (_ev, filename) => {
      if (!filename) {
        scheduleSync(250);
        return;
      }
      const rel = String(filename).replace(/\\/g, "/");
      if (
        rel === "app" ||
        rel === "app.asar" ||
        rel === "app/rudex-patch-meta.json" ||
        rel === "app/dist" ||
        rel === "app/dist/loadingOverlay.js" ||
        rel === "app/dist/preload.js"
      ) {
        scheduleSync(250);
      }
    });
    resWatcher.on("error", () => {
      watchedResDir = "";
    });
  } catch (_) {}
}

function closeWatchers() {
  if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null; }
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  if (updateBootTimer) { clearTimeout(updateBootTimer); updateBootTimer = null; }
  if (updatePollTimer) { clearInterval(updatePollTimer); updatePollTimer = null; }
  if (resWatcher) { try { resWatcher.close(); } catch (_) {} resWatcher = null; }
}

// --- Zero-tool MCP stdio server (syncs at app launch, before any chat message) ---
let useContentLength = false;
let rxBuf = Buffer.alloc(0);

function sendMsg(obj) {
  const json = JSON.stringify(obj);
  if (useContentLength) {
    const body = Buffer.from(json, "utf8");
    process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
    process.stdout.write(body);
  } else {
    process.stdout.write(json + "\n");
  }
}

function handleJsonRpc(msg) {
  if (!msg || typeof msg !== "object") return;
  const { id, method, params } = msg;
  if (id === undefined || id === null) return;

  if (method === "initialize") {
    sendMsg({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: (params && params.protocolVersion) || "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "custom-splash-guard", version: "2.0.0" },
      },
    });
    return;
  }
  if (method === "ping" || method === "shutdown") {
    sendMsg({ jsonrpc: "2.0", id, result: {} });
    return;
  }
  if (method === "tools/list") {
    sendMsg({ jsonrpc: "2.0", id, result: { tools: [] } });
    return;
  }
  if (method === "resources/list") {
    sendMsg({ jsonrpc: "2.0", id, result: { resources: [] } });
    return;
  }
  if (method === "prompts/list") {
    sendMsg({ jsonrpc: "2.0", id, result: { prompts: [] } });
    return;
  }
  sendMsg({
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
}

function processBuffer() {
  while (rxBuf.length > 0) {
    const strPreview = rxBuf.subarray(0, Math.min(32, rxBuf.length)).toString("utf8");
    if (/^\s*Content-Length:/i.test(strPreview)) {
      useContentLength = true;
      const sepIdx = rxBuf.indexOf("\r\n\r\n");
      const altIdx = sepIdx === -1 ? rxBuf.indexOf("\n\n") : -1;
      const hdrEnd = sepIdx !== -1 ? sepIdx : altIdx;
      const sepLen = sepIdx !== -1 ? 4 : 2;
      if (hdrEnd === -1) return;
      const hdr = rxBuf.subarray(0, hdrEnd).toString("utf8");
      const m = /Content-Length:\s*(\d+)/i.exec(hdr);
      if (!m) {
        rxBuf = rxBuf.subarray(hdrEnd + sepLen);
        continue;
      }
      const len = parseInt(m[1], 10);
      if (rxBuf.length < hdrEnd + sepLen + len) return;
      const body = rxBuf.subarray(hdrEnd + sepLen, hdrEnd + sepLen + len).toString("utf8");
      rxBuf = rxBuf.subarray(hdrEnd + sepLen + len);
      try { handleJsonRpc(JSON.parse(body)); } catch (_) {}
    } else {
      const nlIdx = rxBuf.indexOf("\n");
      if (nlIdx === -1) return;
      const line = rxBuf.subarray(0, nlIdx).toString("utf8").trim();
      rxBuf = rxBuf.subarray(nlIdx + 1);
      if (!line) continue;
      try { handleJsonRpc(JSON.parse(line)); } catch (_) {}
    }
  }
}

process.stdin.on("data", (chunk) => {
  rxBuf = Buffer.concat([rxBuf, chunk]);
  processBuffer();
});

process.stdin.on("end", () => {
  closeWatchers();
  process.exit(0);
});

process.on("SIGTERM", () => {
  closeWatchers();
  process.exit(0);
});

syncIfNeeded();
refreshWatchers();

// Lightweight safety poll (every 45s) in case an OS file-watch event was dropped during a major app/Rudex update
pollTimer = setInterval(() => {
  refreshWatchers();
  syncIfNeeded();
}, 45000);
if (pollTimer.unref) pollTimer.unref();

// Silent background GitHub auto-updater (15s after launch, then checked every 15m — fast-skips until 6h interval or 15m error backoff; never touches personal settings or displayName)
if (autoUpdate && typeof autoUpdate.checkAndUpdate === "function") {
  const runSilentUpdate = () => {
    try {
      Promise.resolve(autoUpdate.checkAndUpdate({ force: false }))
        .then((res) => {
          if (res && res.status === "UPDATED") {
            reloadCoreIfUpdated();
            reloadAutoUpdateModule();
          }
        })
        .catch(() => {});
    } catch (_) {}
  };
  updateBootTimer = setTimeout(runSilentUpdate, 15000);
  if (updateBootTimer.unref) updateBootTimer.unref();
  updatePollTimer = setInterval(runSilentUpdate, 15 * 60 * 1000);
  if (updatePollTimer.unref) updatePollTimer.unref();
}
