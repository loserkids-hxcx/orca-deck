# AGENTS.md — Orca Deck

Instructions for AI coding agents. **Section 1** is for installing Orca Deck on a user's machine. **Section 2** is for changing this repository. The human guide is [README.md](README.md); internals are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 1. Install Orca Deck for the user

Goal: the plugin is installed in Ulanzi Studio, the "Orca" preset is linked to the Orca app, and the user knows the one or two manual steps left.

### 1.1 Check first (read-only)

| Check | Windows | macOS |
|---|---|---|
| OS supported | Windows 10+ | macOS 12+ |
| Ulanzi Studio installed | `C:\Program Files (x86)\Ulanzi Studio\UlanziDeck.exe` | `/Applications/Ulanzi Studio.app` |
| Studio opened at least once (data folder exists) | `%APPDATA%\Ulanzi\UlanziDeck` | `~/Library/Application Support/Ulanzi/UlanziDeck` |
| Orca installed | `%LOCALAPPDATA%\Programs\orca\Orca.exe` | `/Applications/Orca.app` |
| Node | Studio's: `C:\Program Files (x86)\Ulanzi Studio\nodejs\node.exe` (or any Node 18+) | found inside the Studio app by the installer, or any Node 18+ |

- **Linux is not supported**: Ulanzi Studio has no Linux build. Stop and tell the user.
- If Studio's data folder is missing, ask the user to open Ulanzi Studio once, then continue.
- If Orca is missing, point the user to https://github.com/stablyai/orca. The plugin installs anyway and shows "Orca fechado" until Orca runs.

### 1.2 Install

From the repository root:

```powershell
# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1
```

```bash
# macOS
chmod +x scripts/install-mac.sh && ./scripts/install-mac.sh
```

The installer copies the plugin to Studio's `Plugins` folder, builds a preset for this machine (in `dist/`, git-ignored) and installs it into `ProfilesV2`. It is idempotent: running it again replaces the same plugin and preset.

Flags: `-Dev`/`--dev` (link instead of copy; only for people editing the code), `-NoProfile`/`--no-profile` (plugin only), `-Uninstall`/`--uninstall`.

### 1.3 Finish

1. **Restart Ulanzi Studio.** Ask the user first: it closes their deck for a few seconds. Quit Studio from the tray icon (Windows) or the menu bar (macOS) and open it again.
2. **macOS only:** the user must grant Ulanzi Studio **Accessibility** access (System Settings › Privacy & Security › Accessibility). You cannot do this for them.
3. Verify:
   - the plugin folder `com.ulanzi.orcadeck.ulanziPlugin` exists in Studio's `Plugins` folder;
   - a profile named "Orca" (macOS: "Orca (Mac)") is in `ProfilesV2`;
   - after the restart, `plugin/com.ulanzi.orcadeck.ulanziPlugin/debug.log` (or the same file in the installed copy) shows the plugin connected.
   - Optional read-only check against the running Orca: `node scripts/test-smoke.js --live`.
4. Tell the user what they get: Status, Needs You (tap = approve, hold = accept for the session), Fleet (turns into Deny), quotas, shortcuts and dials. The deck switches to the Orca preset when Orca is in focus.

### 1.4 Optional extras (only if the user asks)

- **Mascots:** third-party art. The user must clone [mascot-studio](https://github.com/Harriszed/mascot-studio) (and optionally [claude-desktop-pet](https://github.com/Harriszed/claude-desktop-pet)) themselves, then run `node scripts/import-mascots.js <clone> [<clone>]`. Never commit or redistribute the result.
- **Wide-screen backgrounds:** `node scripts/make-parade.js [--season auto]`, `node scripts/make-aquarium.js [--scale 2]`. The output goes to the user data folder; the user picks it in Studio.
- **Copy the wide-screen background to new pages:** only with Ulanzi Studio **closed** (the script refuses otherwise). Run `node scripts/fill-wide-pages.js --dry-run` first, show the user the result, then run it without `--dry-run`.

### 1.5 Never

- Never print, copy, upload or commit `orca-runtime.json`, its token, `libs/bridge-port.js` or `debug.log`.
- Never edit Studio's `ProfilesV2` files while Studio is running; Studio overwrites them on exit.
- Never kill Ulanzi Studio or Orca without asking the user.

## 2. Working on this repository

### 2.1 Hard rules

1. **No secrets or personal data in git.** That covers the Orca token, `libs/bridge-port.js`, logs, e-mails, absolute user paths (`C:\Users\<name>`, `/Users/<name>`), IPs and device IDs. Run `node scripts/validate.js` before every commit: it includes a secret scan.
2. **The Orca token lives only in memory.** `plugin/orca-client.js` re-reads the file when its `mtime` changes. Never log `authToken` or put it in an error message.
3. **Drop sensitive RPC content.** `plugin/orca-state.js` keeps only phase, agent type, short tool name, workspace name and usage numbers. Prompts, messages, paths and e-mails never pass.
4. **RPC methods in use:** `worktree.ps`, `accounts.list` (`refreshUsage:false`), `worktree.activate` and `agent.launch`. Any new method with side effects needs a justification.
5. **Third-party art stays out of the plugin.** Mascot GIFs (Mascot Studio, claude-desktop-pet) and the orca.dev aquarium are never shipped in `plugin/`, presets or releases; users import or generate them. The only exception is the README previews in `docs/media/` (`deck-mascots.gif`, `preview.gif`, `mascots-*.gif` and their `-pt` versions), published by the maintainer's choice with credits in `docs/CREDITS.md`. `.gitignore` blocks `*.gif` except `docs/media/*.gif`.
6. **Published presets are `--generic`.** Personal presets (`--install`) stay in `dist/`, which git ignores.
7. **New user-facing options are opt-in** (off by default) unless they replace existing behavior on purpose.
8. **Every user-facing text exists in Portuguese and English.** Keys: `L("Português", "English")` from `plugin/i18n.js`; shortcuts: `EN` in `plugin/keymap.js`; panels: `data-en` attributes or `OrcaPI.L`. README media come in both languages (`<name>.gif` and `<name>-pt.gif`). See "Language" in docs/ARCHITECTURE.md.

### 2.2 Commands

```bash
node scripts/generate-assets.js     # after changing plugin/orca-art.js or plugin/keymap.js
node scripts/make-readme-media.js [--local] [--lang en|pt]  # README media (both languages); --local adds the mascot/aquarium previews
node scripts/validate.js            # manifest, assets, secret scan
node scripts/test-smoke.js [--live] # offline tests; --live = read-only calls to the running Orca
node scripts/build-profiles.js [--install | --generic]
node scripts/package.js             # dist/release
```

On Windows without a global Node, use `C:\Program Files (x86)\Ulanzi Studio\nodejs\node.exe`. After editing the plugin, restart Ulanzi Studio so it reloads the plugin's Node service.

### 2.3 Layout

```text
plugin/com.ulanzi.orcadeck.ulanziPlugin/
  manifest.json, en.json, pt_PT.json      Ulanzi manifest (UUID com.loserkids.deck.orca, 9 actions)
  libs/core/                              WebSocket client, DeckApp/BaseAction, SVG->PNG/GIF engine (resvg-wasm)
  plugin/app.js                           main service (runs on Studio's embedded Node)
  plugin/actions.js                       the 9 actions
  plugin/orca-client.js, orca-service.js  Orca local runtime client + on-demand polling
  plugin/orca-state.js                    pure normalization (phases, 13 providers, usage windows)
  plugin/keymap.js                        Orca's official Windows/macOS shortcuts
  plugin/orca-art.js                      SVG design system (keys 196x196, dials 126x140)
  plugin/wide-screen.js, parade.js        wide-screen background swapping
  plugin/mascots.js, mascot-deco.js, seasons.js, prefs.js
  plugin/i18n.js                          plugin language (auto from Studio, pt, en) and L(pt, en)
  plugin/launcher.js                      find/launch Orca
  plugin/input/                           native keyboard: Windows (user32) and macOS (System Events)
  property-inspector/                     settings panels (Portuguese UI)
scripts/                                  installers, assets, validation, tests, presets, packaging, extras
docs/                                     README media + ARCHITECTURE.md
```

For hardware rules (D200X key grid, the system-owned wide screen `3_2`, dial sizes) and every design decision, read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing behavior.
