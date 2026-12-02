---
name: custom-splash
description: >-
  Installs, checks status of, or uninstalls the Custom Splash & Winter Atmosphere
  plugin for Google Antigravity 2.0 (Windows, macOS, Linux).
---

# Custom Splash & Winter Atmosphere

Adds a winter/New Year frost-crystal micro-ASCII entrance splash animation at Antigravity startup, an always-on minimalist fairy-light garland and subtle background snowfall across chats, sidebar, and settings, a sleek winter aurora & interactive frost-code constellation on the empty New Chat screen, a soft background chime when a chat finishes a substantive reply while the window is unfocused, and automatic update protection after Antigravity or Rudex updates. Works standalone (without Rudex) or alongside Rudex with any theme settings.

Press `Ctrl+Alt+Shift+N` at any time to cycle modes (`Full Winter` -> `Garland Only` -> `Off`).

## Critical Safety Rules

1. **NEVER terminate or kill Antigravity during an agent turn** — doing so terminates this active session before replying.
2. When `scripts/install.js` outputs `STATUS=LOCKED_NEEDS_ACTIVATOR` on Windows, give the user a clickable `file://` link to `ACTIVATOR_PATH` and ask them to double-click it so Antigravity closes, activates, and relaunches cleanly.

## Choosing the Runtime

Check if `node` is on `PATH`. If not, Antigravity itself acts as Node with `ELECTRON_RUN_AS_NODE=1` and `ELECTRON_NO_ASAR=1`:

- **With Node.js:** `node "<skill_dir>/../../scripts/install.js"`
- **Without Node.js (Windows):** `cmd /c "set ELECTRON_RUN_AS_NODE=1 && set ELECTRON_NO_ASAR=1 && ""%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe"" ""<skill_dir>/../../scripts/install.js"""`
- **Without Node.js (macOS):** `ELECTRON_RUN_AS_NODE=1 ELECTRON_NO_ASAR=1 "/Applications/Antigravity.app/Contents/MacOS/Antigravity" "<skill_dir>/../../scripts/install.js"`

## Operations

### 1. Install or Update

Run `scripts/install.js` (or `scripts/install.js --with-preset` if the user wants the exact author visual preset for Rudex applied as well):
- `STATUS=ACTIVATED`: Custom splash & Winter Atmosphere are installed and ready; ask the user to restart Antigravity once.
- `STATUS=LOCKED_NEEDS_ACTIVATOR`: Give the user a clickable `file://` link to `ACTIVATOR_PATH`.

### 2. Apply or Restore Author Rudex Preset (Optional)

- Apply exact visual preset (also adds `"Winter Dark Claude"` and backs up the user's previous setup as `"Мой прежний стиль"` inside Rudex Studio -> Presets):
  `node "<skill_dir>/../../scripts/apply-preset.js"`
- Restore previous Rudex settings:
  `node "<skill_dir>/../../scripts/apply-preset.js" --restore`

### 3. Check Status

Run `scripts/install.js --status`.

### 4. Uninstall

Run `scripts/uninstall.js`.
