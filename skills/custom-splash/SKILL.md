---
name: custom-splash
description: >-
  Installs, checks status of, or uninstalls the Custom Splash & Live New Chat BG
  plugin for Google Antigravity 2.0 (Windows, macOS, Linux).
---

# Custom Splash & Live New Chat BG

Adds a centered electric-blue micro-ASCII entrance splash animation at Antigravity startup and an interactive micro-code constellation background on the empty New Chat screen, plus an automatic update guard that restores both after Rudex or Antigravity updates.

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

Run `scripts/install.js`:
- `STATUS=ACTIVATED`: Custom splash & New Chat live background are installed and ready; ask the user to restart Antigravity once.
- `STATUS=LOCKED_NEEDS_ACTIVATOR`: Give the user a clickable `file://` link to `ACTIVATOR_PATH`.

### 2. Check Status

Run `scripts/install.js --status`.

### 3. Uninstall

Run `scripts/uninstall.js`.
