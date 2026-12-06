---
name: custom-splash
description: >-
  Installs, checks status of, or uninstalls the Custom Splash & Winter Atmosphere
  plugin for Google Antigravity 2.0 (Windows, macOS, Linux).
---

# Custom Splash & Winter Atmosphere

Adds a winter/New Year frost-crystal micro-ASCII entrance splash animation at Antigravity startup, an always-on minimalist fairy-light garland and gentle background snowfall across chats, sidebar, and settings, a sleek winter aurora & interactive frost-code constellation on the empty New Chat screen, Windows compact single-row top bar cleanup (`A ⌄` menu button + seamless zone colors + clean top-right icons), a soft background chime when a chat finishes a substantive reply while the window is unfocused, and automatic update protection after Antigravity or Rudex updates. Works standalone (without Rudex) or alongside Rudex with any theme settings.

Press `Ctrl+Alt+Shift+N` at any time to cycle modes (`Full Winter` -> `Garland Only` -> `Off`).

## Critical Safety Rules

1. **NEVER terminate or kill Antigravity during an agent turn** — doing so terminates this active session before replying.
2. When `scripts/install.js` outputs `STATUS=LOCKED_NEEDS_ACTIVATOR` on Windows, give the user a clickable `file://` link to `ACTIVATOR_PATH` and ask them to double-click it so Antigravity closes, activates, and relaunches cleanly.
3. Never overwrite the user's personal greeting `displayName` — `scripts/apply-preset.js` preserves it automatically and backs up existing Rudex settings (`"Мой прежний стиль"`).

## Choosing the Runtime

Check if `node` is on `PATH`. If not, Antigravity itself acts as Node with `ELECTRON_RUN_AS_NODE=1` and `ELECTRON_NO_ASAR=1`:

- **With Node.js:** `node "<skill_dir>/../../scripts/install.js"`
- **Without Node.js (Windows):** `cmd /c "set ELECTRON_RUN_AS_NODE=1 && set ELECTRON_NO_ASAR=1 && ""%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe"" ""<skill_dir>/../../scripts/install.js"""`
- **Without Node.js (macOS):** `ELECTRON_RUN_AS_NODE=1 ELECTRON_NO_ASAR=1 "/Applications/Antigravity.app/Contents/MacOS/Antigravity" "<skill_dir>/../../scripts/install.js"`

## Operations

### 1. Install or Update (Winter Plugin Only)

Run `scripts/install.js`:
- `STATUS=ACTIVATED`: Custom splash & Winter Atmosphere are installed and ready; ask the user to restart Antigravity once.
- `STATUS=LOCKED_NEEDS_ACTIVATOR`: Give the user a clickable `file://` link to `ACTIVATOR_PATH`.

### 2. Full 1-to-1 Author Setup (Rudex + Winter Plugin + Author Preset)

1. Check if Rudex is installed (`<Antigravity>/resources/app/rudex-patch-meta.json`). If missing, install Rudex first (`https://github.com/Ivan0967pro/Rudex`) with restart disabled while running inside Antigravity (`RUDEX_NO_RESTART=1` on Windows PowerShell or `--no-restart` on macOS/Linux, or run Rudex's `skills/rudex/scripts/install.js` directly) so Antigravity does not close before step 2.
2. Run `scripts/install.js --with-preset` (safely layers on top of Rudex's `resources/app` even if `app.asar` is still locked waiting for restart, and registers `"Winter Dark Claude"` + backs up existing Rudex settings as `"Мой прежний стиль"` while preserving `displayName`).
3. Verify with `scripts/install.js --status` (`Active dist patched: YES`, `Global plugin installed: ...`) and ask the user to restart Antigravity once (or run Rudex's activator if Rudex printed `LOCKED_NEEDS_ACTIVATOR`).

### 3. Apply or Restore Author Rudex Preset Independently

- Apply exact visual preset:
  `node "<skill_dir>/../../scripts/apply-preset.js"`
- Restore previous Rudex settings:
  `node "<skill_dir>/../../scripts/apply-preset.js" --restore`

### 4. Check Status or Force Update from GitHub

- Check status: `scripts/install.js --status`
- Force immediate update check from GitHub (silent background auto-update also runs automatically every 6 hours without touching user settings or `displayName`; disable via `AGY_CUSTOM_SPLASH_NO_AUTO_UPDATE=1`):
  `node "<skill_dir>/../../scripts/auto-update.js" --force`

### 5. Uninstall

Run `scripts/uninstall.js`.
