"use strict";
// === AGY_CUSTOM_SPLASH_OVERLAY ===
Object.defineProperty(exports, "__esModule", { value: true });
exports.attachLoadingOverlay = attachLoadingOverlay;
const electron_1 = require("electron");
const fs = require("fs");
const os = require("os");
const path = require("path");
const utils_1 = require("./utils");

// Play the full animated entrance once per app launch; secondary windows use the quick loader.
let hasPlayedStartupIntro = false;
let presetIpcRegistered = false;
let titleBarChromeIpcRegistered = false;
const titleBarOverlayStateByWin = new WeakMap();

function installTransparentTitleBarOverlay(win, initialSymbolColor) {
    if (process.platform === "darwin" || !win || win.isDestroyed?.()) return;
    try {
        if (typeof utils_1.hasCustomWindowControls === "function" && utils_1.hasCustomWindowControls(win)) return;
        if (typeof win.setTitleBarOverlay !== "function") return;
        let st = titleBarOverlayStateByWin.get(win);
        if (!st) {
            const origSet = win.setTitleBarOverlay.bind(win);
            st = {
                origSet,
                symbolColor: initialSymbolColor || "#f1f2f6",
                measuredHeight: 0,
            };
            titleBarOverlayStateByWin.set(win, st);
            win.setTitleBarOverlay = (opts) => {
                try {
                    const o = opts && typeof opts === "object" ? opts : {};
                    if (typeof o.symbolColor === "string" && o.symbolColor) {
                        st.symbolColor = o.symbolColor;
                    }
                    const next = {
                        color: "#00000000",
                        symbolColor: st.symbolColor || "#f1f2f6",
                    };
                    const reqH = typeof o.height === "number" && Number.isFinite(o.height) ? Math.round(o.height) : 0;
                    const effH = st.measuredHeight >= 22 ? st.measuredHeight : reqH;
                    if (effH >= 22 && effH <= 68) {
                        next.height = effH;
                    }
                    return st.origSet(next);
                }
                catch (_) {
                    return undefined;
                }
            };
        } else if (initialSymbolColor) {
            st.symbolColor = initialSymbolColor;
        }
        // Apply transparent overlay immediately so opaque #111114 box never appears
        win.setTitleBarOverlay({ color: "#00000000", symbolColor: st.symbolColor });
    }
    catch (_) {}
}

function ensureTitleBarChromeIpc() {
    if (titleBarChromeIpcRegistered) return;
    titleBarChromeIpcRegistered = true;
    try {
        if (!electron_1.ipcMain || typeof electron_1.ipcMain.handle !== "function") return;
        try { electron_1.ipcMain.removeHandler?.("agy-custom-splash:sync-titlebar-chrome"); } catch (_) {}
        electron_1.ipcMain.handle("agy-custom-splash:sync-titlebar-chrome", (event, payload) => {
            if (process.platform === "darwin") return { ok: true };
            try {
                const p = payload && typeof payload === "object" ? payload : {};
                let win = null;
                if (typeof utils_1.resolveHubWindowFromWebContents === "function" && event?.sender) {
                    win = utils_1.resolveHubWindowFromWebContents(event.sender);
                }
                if (!win && typeof electron_1.BrowserWindow?.fromWebContents === "function" && event?.sender) {
                    win = electron_1.BrowserWindow.fromWebContents(event.sender);
                }
                if (!win) {
                    const wins = typeof utils_1.getHubWindows === "function"
                        ? utils_1.getHubWindows()
                        : (electron_1.BaseWindow?.getAllWindows?.() || electron_1.BrowserWindow?.getAllWindows?.() || []);
                    win = wins.find((w) => w && !w.isDestroyed?.()) || null;
                }
                if (!win || win.isDestroyed?.()) return { ok: false };
                if (typeof utils_1.hasCustomWindowControls === "function" && utils_1.hasCustomWindowControls(win)) {
                    return { ok: true };
                }
                const symCol = p.isLight ? "#141418" : "#f1f2f6";
                installTransparentTitleBarOverlay(win, symCol);
                const st = titleBarOverlayStateByWin.get(win);
                if (st) {
                    st.symbolColor = symCol;
                    const h = typeof p.height === "number" && Number.isFinite(p.height) ? Math.round(p.height) : 0;
                    if (h >= 22 && h <= 64) {
                        st.measuredHeight = h;
                    }
                    const next = { color: "#00000000", symbolColor: symCol };
                    if (st.measuredHeight >= 22 && st.measuredHeight <= 64) {
                        next.height = st.measuredHeight;
                    }
                    st.origSet(next);
                }
                return { ok: true };
            }
            catch (_) {
                return { ok: false };
            }
        });
    }
    catch (_) {}
}
ensureTitleBarChromeIpc();

function ensurePendingPresetIpc() {
    if (presetIpcRegistered) return;
    presetIpcRegistered = true;
    try {
        if (!electron_1.ipcMain || typeof electron_1.ipcMain.handle !== "function") return;
        try { electron_1.ipcMain.removeHandler?.("agy-custom-splash:consume-pending-preset"); } catch (_) {}
        electron_1.ipcMain.handle("agy-custom-splash:consume-pending-preset", () => {
            try {
                const userData = electron_1.app.getPath("userData");
                const pendingPath = path.join(userData, "agy_studio_pending_preset.json");
                if (!fs.existsSync(pendingPath)) return null;
                const raw = fs.readFileSync(pendingPath, "utf8");
                try { fs.unlinkSync(pendingPath); } catch (_) {}
                const parsed = JSON.parse(raw);
                return parsed && typeof parsed === "object" ? parsed : null;
            }
            catch (_) {
                return null;
            }
        });
    }
    catch (_) {}
}
ensurePendingPresetIpc();

try {
    if (electron_1.app && typeof electron_1.app.whenReady === "function") {
        void electron_1.app.whenReady().then(() => {
            try {
                const wins = typeof utils_1.getHubWindows === "function"
                    ? utils_1.getHubWindows()
                    : (electron_1.BaseWindow?.getAllWindows?.() || electron_1.BrowserWindow?.getAllWindows?.() || []);
                for (let i = 0; i < wins.length; i++) installTransparentTitleBarOverlay(wins[i]);
            }
            catch (_) {}
        }).catch(() => {});
        electron_1.app.on?.("browser-window-created", (_ev, w) => {
            installTransparentTitleBarOverlay(w);
        });
    }
}
catch (_) {}

function getCustomSplashPath() {
    const candidates = [];
    try {
        candidates.push(path.join(os.homedir(), ".gemini", "config", "plugins", "custom-splash", "assets", "splash.html"));
    }
    catch (_) {}
    try {
        const userData = electron_1.app.getPath("userData");
        candidates.push(path.join(userData, "custom-splash", "splash.html"));
    }
    catch (_) {}
    for (let i = 0; i < candidates.length; i++) {
        try {
            if (candidates[i] && fs.existsSync(candidates[i])) {
                return candidates[i];
            }
        }
        catch (_) {}
    }
    return null;
}

function getLoadingHtml(foregroundColor, backgroundColor) {
    return `
<!DOCTYPE html>
<html>
<head>
<style>
  body {
    margin: 0;
    padding: 0;
    background: ${backgroundColor};
    color: ${foregroundColor};
    font-family: system-ui, -apple-system, sans-serif;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100vh;
    overflow: hidden;
    -webkit-app-region: drag;
    -webkit-user-select: none;
  }
  .logo {
    width: 64px;
    height: 64px;
    color: ${foregroundColor};
    animation: logo-pulse 2.2s infinite ease-in-out;
  }
  @keyframes logo-pulse {
    0%, 100% { opacity: 0.25; }
    50% { opacity: 0.5; }
  }
</style>
</head>
<body>
  <svg class="logo" viewBox="0 0 180 180" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M144.248 149.062C151.748 154.688 162.998 150.938 152.685 140.625C121.748 110.625 128.31 28.125 89.8727 28.125C51.4352 28.125 57.9977 110.625 27.0602 140.625C15.8102 151.875 27.9977 154.688 35.4977 149.062C64.5602 129.375 62.6852 94.6875 89.8727 94.6875C117.06 94.6875 115.185 129.375 144.248 149.062Z" fill="currentColor"/>
  </svg>
</body>
</html>
  `;
}

function attachDefaultLoadingOverlay(win, foregroundColor, backgroundColor) {
    const view = new electron_1.WebContentsView({
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
        },
    });
    const html = getLoadingHtml(foregroundColor, backgroundColor);
    void view.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    win.contentView.addChildView(view);
    const updateBounds = () => {
        if (win.isDestroyed?.() || view.webContents?.isDestroyed?.()) {
            return;
        }
        const [width, height] = win.getContentSize();
        view.setBounds({ x: 0, y: 0, width, height });
    };
    updateBounds();
    win.on("resize", updateBounds);
    const hubContents = (0, utils_1.getHubWebContents)(win) ?? win.webContents;
    let cleanedUp = false;
    const cleanupOverlay = () => {
        if (cleanedUp) {
            return;
        }
        cleanedUp = true;
        try {
            if (!win.isDestroyed?.()) {
                win.contentView.removeChildView(view);
            }
        }
        catch (_) {}
        if (!win.isDestroyed?.()) {
            win.off?.("resize", updateBounds);
        }
        try {
            if (!view.webContents?.isDestroyed?.()) {
                view.webContents.close?.();
            }
        }
        catch (_) {}
    };
    hubContents?.once("did-finish-load", cleanupOverlay);
    win.once?.("closed", () => {
        hubContents?.off?.("did-finish-load", cleanupOverlay);
        cleanupOverlay();
    });
}

function attachLoadingOverlay(win, foregroundColor, backgroundColor) {
    installTransparentTitleBarOverlay(win, foregroundColor);
    const customSplashPath = !hasPlayedStartupIntro ? getCustomSplashPath() : null;
    if (!customSplashPath) {
        attachDefaultLoadingOverlay(win, foregroundColor, backgroundColor);
        return;
    }
    hasPlayedStartupIntro = true;

    const view = new electron_1.WebContentsView({
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            transparent: true,
        },
    });
    view.setBackgroundColor?.("#00000000");

    const hubContents = (0, utils_1.getHubWebContents)(win) ?? win.webContents;
    let cleanedUp = false;
    let hubLoaded = false;
    let splashDomReady = false;
    let skipFallbackTimer = null;
    let hardSafetyTimer = null;

    const updateBounds = () => {
        if (win.isDestroyed?.() || view.webContents?.isDestroyed?.()) {
            return;
        }
        const [width, height] = win.getContentSize();
        if (width > 0 && height > 0) {
            view.setBounds({ x: 0, y: 0, width, height });
        }
    };

    const notifyHubReady = () => {
        if (cleanedUp || !splashDomReady || view.webContents?.isDestroyed?.()) {
            return;
        }
        void view.webContents.executeJavaScript("window.__AGY_HUB_READY__ && window.__AGY_HUB_READY__()").catch(() => undefined);
    };

    const requestSkip = () => {
        if (cleanedUp || view.webContents?.isDestroyed?.()) {
            return;
        }
        if (splashDomReady) {
            void view.webContents.executeJavaScript("window.__AGY_SKIP__ && window.__AGY_SKIP__()").catch(() => {
                if (hubLoaded) cleanupOverlay();
            });
        }
        else if (hubLoaded) {
            cleanupOverlay();
        }
        if (!skipFallbackTimer) {
            skipFallbackTimer = setTimeout(() => {
                if (hubLoaded) {
                    cleanupOverlay();
                }
            }, 1400);
        }
    };

    const onBeforeInput = (event, input) => {
        if (cleanedUp || !input || input.type !== "keyDown" || input.isAutoRepeat) {
            return;
        }
        if (input.key === "Escape" || input.code === "Escape" ||
            input.key === " " || input.code === "Space" ||
            input.key === "Enter" || input.code === "Enter") {
            event.preventDefault();
            requestSkip();
        }
    };

    const onPageTitleUpdated = (_event, title) => {
        if (title === "__SPLASH_DONE__") {
            cleanupOverlay();
        }
    };

    const onDomReady = () => {
        splashDomReady = true;
        try {
            if (!view.webContents?.isDestroyed?.()) {
                view.webContents.focus?.();
            }
        }
        catch (_) {}
        if (hubLoaded) {
            notifyHubReady();
        }
    };

    const onHubLoaded = () => {
        hubLoaded = true;
        notifyHubReady();
    };

    const onSplashFailed = () => {
        if (hubLoaded) {
            cleanupOverlay();
        }
        else {
            hubContents?.once("did-finish-load", cleanupOverlay);
        }
    };

    function cleanupOverlay() {
        if (cleanedUp) {
            return;
        }
        cleanedUp = true;
        if (skipFallbackTimer) {
            clearTimeout(skipFallbackTimer);
            skipFallbackTimer = null;
        }
        if (hardSafetyTimer) {
            clearTimeout(hardSafetyTimer);
            hardSafetyTimer = null;
        }
        try {
            hubContents?.off?.("did-finish-load", onHubLoaded);
            hubContents?.off?.("did-finish-load", cleanupOverlay);
            hubContents?.off?.("before-input-event", onBeforeInput);
        }
        catch (_) {}
        try {
            if (!view.webContents?.isDestroyed?.()) {
                view.webContents.off?.("before-input-event", onBeforeInput);
                view.webContents.off?.("page-title-updated", onPageTitleUpdated);
                view.webContents.off?.("dom-ready", onDomReady);
                view.webContents.off?.("did-fail-load", onSplashFailed);
                view.webContents.off?.("render-process-gone", onSplashFailed);
            }
        }
        catch (_) {}
        try {
            if (!win.isDestroyed?.()) {
                win.off?.("resize", updateBounds);
                win.contentView?.off?.("bounds-changed", updateBounds);
                win.contentView.removeChildView(view);
            }
        }
        catch (_) {}
        try {
            if (!view.webContents?.isDestroyed?.()) {
                view.webContents.close?.();
            }
        }
        catch (_) {}
        try {
            if (!win.isDestroyed?.() && hubContents && !hubContents.isDestroyed?.()) {
                hubContents.focus?.();
            }
        }
        catch (_) {}
    }

    view.webContents.on("dom-ready", onDomReady);
    view.webContents.on("page-title-updated", onPageTitleUpdated);
    view.webContents.on("before-input-event", onBeforeInput);
    view.webContents.on("did-fail-load", onSplashFailed);
    view.webContents.on("render-process-gone", onSplashFailed);

    void view.webContents.loadFile(customSplashPath).catch(() => {
        onSplashFailed();
    });
    win.contentView.addChildView(view);
    updateBounds();
    win.on("resize", updateBounds);
    win.contentView?.on?.("bounds-changed", updateBounds);

    hubContents?.once("did-finish-load", onHubLoaded);
    hubContents?.on?.("before-input-event", onBeforeInput);

    // Hard safety cap so the splash can never block the app
    hardSafetyTimer = setTimeout(() => {
        cleanupOverlay();
    }, 15000);

    win.once?.("closed", () => {
        cleanupOverlay();
    });
}
