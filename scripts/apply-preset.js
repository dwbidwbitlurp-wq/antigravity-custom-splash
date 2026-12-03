#!/usr/bin/env node
"use strict";
process.noAsar = true;

const fs = require("fs");
const path = require("path");
const core = require("./splash-core");

const PENDING_PRESET_FILENAME = "agy_studio_pending_preset.json";
const BACKUP_FILENAME = "agy_studio_settings.before-winter-preset.json";
const SETTINGS_FILENAME = "agy_studio_settings.json";
const AUTHOR_PRESET_ID = "sp-winter-dark-claude";
const PREV_PRESET_ID = "sp-before-winter-preset";

function parseArgs(argv) {
  const opts = { restore: false, presetPath: "" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--restore" || a === "--undo") opts.restore = true;
    else if (a === "--preset" && argv[i + 1]) opts.presetPath = argv[++i];
  }
  return opts;
}

function resolvePresetPath(explicit) {
  const candidates = [
    explicit,
    path.resolve(__dirname, "..", "presets", "winter-dark-claude.json"),
    path.join(core.getPluginsBaseDir(), "custom-splash", "presets", "winter-dark-claude.json"),
  ].filter(Boolean);
  for (const c of candidates) {
    const p = path.resolve(c);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function buildRudexSnapshot(settingsObj) {
  const s = settingsObj && typeof settingsObj === "object" ? settingsObj : {};
  const snap = {};
  const keys = [
    "appearance", "greeting", "studioUi", "limitsWidget",
    "viewMode", "layoutMode", "dockPosition", "pinned", "miniFields",
    "thinkingInRussian", "workLogInRussian", "composerDraftsEnabled", "inputHistoryEnabled",
    "liveEditInline", "optimization", "quotaAutomation", "keybindings", "pcControl", "customLabels",
  ];
  for (const k of keys) {
    if (s[k] !== undefined) snap[k] = JSON.parse(JSON.stringify(s[k]));
  }
  return snap;
}

function buildRudexPresetCard(id, name, settingsObj, accentSwatchOverride) {
  const app = (settingsObj && settingsObj.appearance) || {};
  const sui = (settingsObj && settingsObj.studioUi) || {};
  return {
    id,
    name,
    createdAt: Date.now(),
    preview: {
      presetId: app.presetId || "custom",
      bg: app.canvasBg || "#191919",
      accent: accentSwatchOverride || app.accentColor || "#eb9a5e",
      uiStyle: (app.uiStyle && app.uiStyle.preset) || "antigravity",
      hasWallpaper: Boolean(app.wallpaper && app.wallpaper.type && app.wallpaper.type !== "none"),
      limitsOn: Boolean(settingsObj && settingsObj.limitsWidget && settingsObj.limitsWidget.enabled),
      widgetTheme: sui.widgetTheme || "glass",
    },
    snapshot: buildRudexSnapshot(settingsObj),
  };
}

function mergePresetIntoSettings(existing, patch) {
  const next = Object.assign({}, existing && typeof existing === "object" ? JSON.parse(JSON.stringify(existing)) : {});
  const hadExistingSettings = Boolean(existing && typeof existing === "object" && existing.appearance);

  if (patch.appearance && typeof patch.appearance === "object") {
    next.appearance = JSON.parse(JSON.stringify(patch.appearance));
  }
  if (patch.greeting && typeof patch.greeting === "object") {
    const prevGreeting = next.greeting && typeof next.greeting === "object" ? next.greeting : {};
    const mergedGreeting = Object.assign({}, prevGreeting, patch.greeting);
    if (typeof prevGreeting.displayName === "string" && prevGreeting.displayName.trim()) {
      mergedGreeting.displayName = prevGreeting.displayName;
    }
    next.greeting = mergedGreeting;
  }
  if (patch.studioUi && typeof patch.studioUi === "object") {
    next.studioUi = Object.assign({}, next.studioUi || {}, patch.studioUi);
  }
  if (Array.isArray(patch.customLabels)) {
    next.customLabels = JSON.parse(JSON.stringify(patch.customLabels));
  }
  for (const objKey of ["liveEditInline", "limitsWidget", "miniFields", "keybindings", "quotaAutomation", "optimization", "pcControl"]) {
    if (patch[objKey] && typeof patch[objKey] === "object") {
      next[objKey] = Object.assign({}, next[objKey] || {}, patch[objKey]);
    }
  }
  for (const scalarKey of [
    "panelEnabled", "pinned", "viewMode", "layoutMode", "dockPosition", "showMiniTps", "zenMode",
    "thinkingInRussian", "workLogInRussian", "composerDraftsEnabled", "inputHistoryEnabled", "trackHistory", "autoCheckUpdates",
  ]) {
    if (patch[scalarKey] !== undefined) next[scalarKey] = patch[scalarKey];
  }

  // Register both the author's preset and (if present) the user's previous setup in Rudex native Settings Presets!
  const list = Array.isArray(next.settingsPresets) ? next.settingsPresets.filter((p) => p && p.id !== AUTHOR_PRESET_ID) : [];
  if (hadExistingSettings && !list.some((p) => p && p.id === PREV_PRESET_ID)) {
    list.unshift(buildRudexPresetCard(PREV_PRESET_ID, "Мой прежний стиль", existing));
  }
  list.unshift(buildRudexPresetCard(AUTHOR_PRESET_ID, "Winter Dark Claude", next, "#eb9a5e"));
  next.settingsPresets = list.slice(0, 24);
  next.activeSettingsPresetId = AUTHOR_PRESET_ID;

  return next;
}

function applyPreset(options = {}) {
  const userDataDir = options.userDataDir || core.getUserDataDir();
  const settingsPath = path.join(userDataDir, SETTINGS_FILENAME);
  const backupPath = path.join(userDataDir, BACKUP_FILENAME);
  const pendingPath = path.join(userDataDir, PENDING_PRESET_FILENAME);

  fs.mkdirSync(userDataDir, { recursive: true });

  if (options.restore) {
    if (!fs.existsSync(backupPath)) {
      return { ok: false, status: "NO_BACKUP" };
    }
    const rawBackup = fs.readFileSync(backupPath, "utf8");
    const parsedBackup = JSON.parse(rawBackup);
    core.writeFileAtomic(settingsPath, rawBackup);
    const restorePatch = {
      appearance: parsedBackup.appearance,
      greeting: parsedBackup.greeting,
      studioUi: parsedBackup.studioUi,
      customLabels: parsedBackup.customLabels,
      liveEditInline: parsedBackup.liveEditInline,
      limitsWidget: parsedBackup.limitsWidget,
      miniFields: parsedBackup.miniFields,
      keybindings: parsedBackup.keybindings,
      quotaAutomation: parsedBackup.quotaAutomation,
      optimization: parsedBackup.optimization,
      pcControl: parsedBackup.pcControl,
      panelEnabled: parsedBackup.panelEnabled,
      pinned: parsedBackup.pinned,
      viewMode: parsedBackup.viewMode,
      layoutMode: parsedBackup.layoutMode,
      dockPosition: parsedBackup.dockPosition,
      showMiniTps: parsedBackup.showMiniTps,
      zenMode: parsedBackup.zenMode,
      thinkingInRussian: parsedBackup.thinkingInRussian,
      workLogInRussian: parsedBackup.workLogInRussian,
      composerDraftsEnabled: parsedBackup.composerDraftsEnabled,
      inputHistoryEnabled: parsedBackup.inputHistoryEnabled,
      trackHistory: parsedBackup.trackHistory,
      autoCheckUpdates: parsedBackup.autoCheckUpdates,
      settingsPresets: Array.isArray(parsedBackup.settingsPresets) ? parsedBackup.settingsPresets : [],
      activeSettingsPresetId: parsedBackup.activeSettingsPresetId || "",
    };
    core.writeFileAtomic(pendingPath, JSON.stringify(restorePatch, null, 2));
    return { ok: true, status: "RESTORED", backupPath };
  }

  const presetPath = resolvePresetPath(options.presetPath);
  if (!presetPath) {
    return { ok: false, status: "MISSING_PRESET_FILE" };
  }

  const preset = JSON.parse(fs.readFileSync(presetPath, "utf8"));
  if (!preset || !preset.patch || typeof preset.patch !== "object") {
    return { ok: false, status: "INVALID_PRESET" };
  }

  let existing = {};
  if (fs.existsSync(settingsPath)) {
    const rawExisting = fs.readFileSync(settingsPath, "utf8");
    if (!fs.existsSync(backupPath)) {
      core.writeFileAtomic(backupPath, rawExisting);
    }
    try { existing = JSON.parse(rawExisting); } catch (_) { existing = {}; }
  }

  const merged = mergePresetIntoSettings(existing, preset.patch);
  core.writeFileAtomic(settingsPath, JSON.stringify(merged, null, 2));

  const ipcPatch = {
    appearance: merged.appearance,
    greeting: merged.greeting,
    studioUi: merged.studioUi,
    customLabels: merged.customLabels,
    liveEditInline: merged.liveEditInline,
    limitsWidget: merged.limitsWidget,
    miniFields: merged.miniFields,
    keybindings: merged.keybindings,
    quotaAutomation: merged.quotaAutomation,
    optimization: merged.optimization,
    pcControl: merged.pcControl,
    panelEnabled: merged.panelEnabled,
    pinned: merged.pinned,
    viewMode: merged.viewMode,
    layoutMode: merged.layoutMode,
    dockPosition: merged.dockPosition,
    showMiniTps: merged.showMiniTps,
    zenMode: merged.zenMode,
    thinkingInRussian: merged.thinkingInRussian,
    workLogInRussian: merged.workLogInRussian,
    composerDraftsEnabled: merged.composerDraftsEnabled,
    inputHistoryEnabled: merged.inputHistoryEnabled,
    trackHistory: merged.trackHistory,
    autoCheckUpdates: merged.autoCheckUpdates,
    settingsPresets: merged.settingsPresets,
    activeSettingsPresetId: merged.activeSettingsPresetId,
  };
  core.writeFileAtomic(pendingPath, JSON.stringify(ipcPatch, null, 2));

  return {
    ok: true,
    status: "APPLIED",
    presetId: preset.id || "winter-dark-claude",
    settingsPath,
    backupPath: fs.existsSync(backupPath) ? backupPath : "",
  };
}

if (require.main === module) {
  const opts = parseArgs(process.argv.slice(2));
  const res = applyPreset(opts);
  console.log("PRESET_STATUS=" + res.status);
  if (res.presetId) console.log("PRESET_ID=" + res.presetId);
  if (res.settingsPath) console.log("SETTINGS_PATH=" + res.settingsPath);
  if (res.backupPath) console.log("BACKUP_PATH=" + res.backupPath);
  if (!res.ok) process.exitCode = 1;
}

module.exports = { applyPreset, mergePresetIntoSettings };
