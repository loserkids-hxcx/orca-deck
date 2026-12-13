# Orca Deck — architecture and design notes

Internals for contributors and coding agents. Installation steps: [AGENTS.md](../AGENTS.md). User guide: [README.md](../README.md).

## Orca runtime (learned from Orca's source)

- **Metadata:** `orca-runtime.json` in Orca's userData folder. `ORCA_USER_DATA_PATH` takes precedence.
  - Windows: `%APPDATA%\orca`
  - macOS: `~/Library/Application Support/orca`
  - Linux: `$XDG_CONFIG_HOME/orca`
- **Transport:** `named-pipe` (Windows) or `unix` socket (macOS/Linux). NDJSON protocol: `{id, authToken, method, params}\n`.
  - Response: `{id, ok, result|error, _meta}`. Ignore `_keepalive` frames.
  - One request per connection.
  - Streaming methods (`agentSession.subscribeStatus`) do not work on this transport, hence polling.
- **Agents:** `worktree.ps {limit, includeAgentWait:true}` returns `worktrees[].agents[]` with `state`, `toolName` and `agentType`. State to phase:
  - `working` + `toolName` → **executing**
  - `working` without a tool → **thinking**
  - `blocked` / `waiting` → **needs you**
  - `done` → **done**. It expires after 20 s (`DONE_TTL_MS` in `summarizeWorktrees`), because Orca only leaves *done* on the next prompt.
- **Paired servers** (`plugin/orca-remote.js`): an Orca server deployed over SSH has its own runtime. The local `worktree.ps` only names it in `hostScope.omittedHostIds` (`runtime:<environment id>`); plain SSH targets are already included. Each one is polled every 3 s with `orca worktree ps --environment <id>`, because the CLI owns the pairing and the tunnel (about 0.5 s per call).
  - A server never reports an active workspace. When the desktop shows a remote one, no local workspace is `isActive`, so the remote workspace counts as on screen only if it is the single one with agents.
  - `orca worktree activate --environment` does not move the desktop. `plugin/remote-activate.js` calls `worktree.activate` with `navigation: "clients"` through the client shipped in Orca (run by Orca's own Node, `ELECTRON_RUN_AS_NODE`). That is an internal module: if it changes, `searchJump` types the repo name into "Search everything" (`Mod+K`, Enter) instead. Other clients connected to the same server follow too.
  - Usage is still the local `accounts.list`: the CLI exposes no rate limits for a server.
- **Usage:** `accounts.list` → `rateLimits.<provider>` for the 13 providers. Each one has `session`, `weekly`, `fableWeekly`, `monthly`, `buckets`, `prepaidBalance` and `status`.
  - `unavailable` = not connected.
  - Window order mirrors Orca's `getUsageWindowSections`.
  - `hasUsageData` (auto mode) keeps providers that are `ok`, plus `error`/`fetching` providers that still have `sections`/`prepaid`. Claude often reports `error`/rate-limited while its data is valid. The key then marks the data as stale ("dados anteriores").
- **Open agent:** `agent.launch {agent, target:{kind:"existing", worktree:"id:<active worktree>"}, surface:"chat"|"terminal", presentation:"focused", prompt?:{text, delivery}}`. The active worktree comes from `worktree.ps` (`isActive`). Agent IDs: Orca's `src/shared/agent-launch/catalog/tui-agent-display-names.ts` (mirrored in `plugin/agents.js`).
  - "Continue in terminal" for a native chat session is renderer-only logic (`runNativeChatCliFork`): no shortcut, no RPC.
  - `terminal.toggleNativeChat` only applies to agents opened in a terminal tab. `Ctrl+PageUp/PageDown` only cycles terminal tabs.
- **Shortcuts:** source of truth is Orca's `src/shared/keybindings/definitions-core-*.ts`. `Mod` = Ctrl (Windows/Linux) or Cmd (macOS). Update `plugin/keymap.js` when Orca changes them.
- **Approvals:** `agentSession.respondToApproval` exists (options `allow`, `allowForSession`, `deny`), but only for native chat sessions. It also needs a mutation envelope with a runtime fence, a sha256 payload fingerprint and the item revision. We use keys instead (see below).

## Release formats

- **Profiles:** Ulanzi Studio exports a profile as `<name>.ulanziDeckProfile`: the ASCII line `#Version: 2\n` followed by a zip whose root is the `<profile-id>.ulanziProfile/` folder (`manifest.json`, `icon`, `Profiles/<page-id>/{manifest.json, Images/, Files/}`). Its import dialog accepts `*.ulanziDeckProfile`, `*.zip` and `*.ulanziDeckProfilePack`. `scripts/build-profiles.js` writes exactly that format. Studio's export drops `App` and keeps the device serial; ours keeps `App` (the Orca link) and leaves the device empty.
- **Plugin:** Studio 3.4.16 has no UI to install a plugin from a file: its plugin list only shows the Store. (The binary contains `PluginInstall::installLocal` and a `*.ulanziPlugin` filter, but nothing in the UI reaches them.) A local plugin is a folder in `Plugins/`, so `scripts/package.js` ships `com.ulanzi.orcadeck.ulanziPlugin.zip` with the plugin folder at the zip root, ready for `Expand-Archive`/`unzip` straight into `Plugins/`.

## Language (pt / en)

- One language for the whole plugin, in `prefs.json` (`lang`: `"auto"` | `"pt"` | `"en"`, default `"auto"`). Ulanzi Studio passes its UI language as the plugin's 3rd argument (`pt-PT` for Portuguese); `"auto"` maps `pt*` to Portuguese and anything else to English (`plugin/i18n.js`).
- Plugin texts are written inline as `L("Português", "English")`. Shortcut and dial names: Portuguese in `COMMANDS`/`DIAL_PRESETS`, English in `EN`/`DIAL_EN` (`plugin/keymap.js`); the smoke test fails if a command has no English text.
- Panels: Portuguese in the HTML, English in `data-en` / `data-en-placeholder` / `data-en-title`; `common.js` swaps them and adds the global **Orca Deck language** selector to every panel. Dynamic texts use `OrcaPI.L(pt, en)`; lists built from `catalog.js` (which carries `labelEn`/`groupEn`) use `OrcaPI.onLang`.
- Changing the language re-renders every key at once. Static library icons (`assets/`) are drawn in English.
- README media: `scripts/make-readme-media.js` writes `<name>.gif` (English, README.md) and `<name>-pt.gif` (README.pt-BR.md).

## D200X hardware

- Keys are `196×196`. Coordinates: `0_0..0_3`, `1_0..1_3`, `2_0..2_2`, `3_0..3_2`, `4_0`, `4_1`.
- **`3_2` belongs to the system** (clock/background) and **`4_2` does not exist** (merged into `3_2`).
- Dials are `2_3`, `3_3`, `4_3`, with a `126×140` canvas. Keep them static (no GIF): their strip is shared with the clock.
- Encoder actions must declare `Devices: ["D200","D200H","D200X"]`.

## Approve / deny

- **Needs You:** tap = Enter (approve once). Hold runs `holdAction`. The default is `session`, which sends `sessionKeys` (default `2`, "yes, don't ask again this session" in Claude Code, Codex and Gemini CLI).
  - The hold time is set per key with `holdSec` (0.4–5 s, default 1.5). The action exposes it through a `longPressMs` getter, which the core (`_onKeyInvoke`) uses instead of the global value.
  - The alert color is `C.approve` (green).
- **Fleet:** with `deny` on (the default) and someone in *needs*, the key becomes "NEGAR" (`denySvg`, or `denyMascotSvg` with `buttonMascot("stop")`). Tap = Esc.
- If the agent is in another workspace, both keys jump to it first.

## Wide screen `3_2`

- Plugins **cannot** draw on `3_2` (system action `smallwindow.window`). The background is a GIF at `ProfilesV2/<profile>/Profiles/<page>/Images/<uuid>.gif` (`ViewParam[0].IconRel`). `SmallViewMode` picks the mode (clock, PC stats, solid…); in clock modes the GIF sits behind the time.
- Tested on Studio 3.4.16: rewriting the file does not refresh the screen. Studio re-sends the background only when the **profile loads**. The copy in `UlanziDeck/temp` is not re-read either. There is no plugin command to switch or reload a profile.
- `plugin/wide-screen.js` finds every page with a 3_2 GIF in any profile that has a `com.loserkids.deck.orca.*` action, new pages included.
  - It keeps the original in `<userData>/orca-deck/wide/originals` and writes the replacement. It restores the original on shutdown.
  - If the user picks another background in Studio (different hash), that becomes the new original.
- **Activity mascot** (opt-in; `optIn` flag in `wide/state.json`): the original background with the mascot of the current activity in the bottom-right corner (`composeMascot` in `plugin/gif-tools.js`, cached in `wide/composed`).
  - It appears after 3 s of agent activity, switches at once between activities, shows `done` for 20 s and then restores the original.
  - While it is on, agent polling continues even when the profile is off screen.
- **Seasonal background** (pref `seasonWide`: `off` | `parade` | `overlay`, default off): `WideScreen` gets a `seasonal()` provider, and `enabled` = activity opt-in **or** an active holiday.
  - With no activity mascot, `desired()` returns `season:<id>:<mode>`. `parade` uses `buildParade` (`plugin/parade.js`, shared with `scripts/make-parade.js`); `overlay` runs `drawFx` over the original. Cached as `wide/composed/season-v1-*`.
  - On shutdown, `restoreAll({keepSeasonal:true})` keeps the holiday background, since Studio only re-reads it on the next load. When the holiday ends, `tick()` restores the original.
- New pages have no GIF (`ViewParam[0].Icon:""`). `scripts/fill-wide-pages.js` copies the main page's `3_2` to them. It only runs with Studio closed (it refuses if `UlanziDeck.exe` is running), creates the page folder if Studio has not written it yet, and backs up to `<userData>/orca-deck/page-backups`.
- `scripts/make-aquarium.js` downloads the orca.dev screensaver chunk (found by the string `orca:open-screensaver`). It runs the chunk in `node:vm` with a software Canvas2D and a fake React, and writes `<userData>/orca-deck/orca-aquarium[-2x].gif` with a cross-faded loop seam. The chunk has no published license: the script and the README preview are the only things in the repo; the downloaded code is never stored.

## Mascots

- **Packs** (`plugin/mascots.js`): 480×440 transparent GIFs from Mascot Studio. They have no redistribution license, so they are never shipped with the plugin (README previews aside). `scripts/import-mascots.js <clone>` copies them to `<userData>/orca-deck/mascot`.
  - `mascotState(phase, tool)` maps phase and tool to a state, with a fallback chain (`FALLBACK`).
  - One crop per pack (median of the edges) keeps the scale equal across states.
  - `VARIANTS` lists the variations per state. A `VariantRotator` (one per key) starts with the main animation when the state changes and moves on every `ROTATE_MS` (12 s, or one full loop for longer GIFs). The action schedules the repaint (`mascotVariant` in `actions.js`, option `mascotRotate`).
  - Long GIFs are thinned to 36 frames (`thinFrames`) with the same duration. Caches: decoded RGBA (only 3, they are large) and key PNGs (up to 64).
- `plugin/pet-svg.js` converts claude-desktop-pet SVGs into 480×440 transparent GIFs. Those SVGs are only `<rect>`s in `<g class="cm-frame cm-frame-N">`, animated with CSS `steps(1,end)` opacity; the rectangles are rasterized without an SVG renderer. Used only by `import-mascots.js`. `encodeGif(..., { transparent: true })` reserves index 255.
- **Status key:** shows the mascot in every phase when a pack is installed (`statusMascotSvg`). Turned off with `mascot: false`.
- **Needs You key:** `asleep` while Orca is offline; standby rotates `waiting-for-you`, `walking`, `idle-look-around` and `idle-breathe`; `greeting` when called (green, `×N`).
  - Sound: `plugin/sound.js` (Windows `System.Media.SoundPlayer` with `C:\Windows\Media\*.wav`; macOS `afplay` with `/System/Library/Sounds`). It plays when the count goes up, at most once every 8 s overall (`app.playAlert`).
- **Decoration** (`plugin/mascot-deco.js`, own art, MIT, can be committed):
  - `PROPS` are character grids (palette `PAL`) of three types: `hat` (last row on top of the head), `hold` (the `grip` cell at the tip of the widest row = the arm) and `face` (below the eyes).
  - `bodyInfo` finds the body by its color `#DD775B` (largest run per row, ignoring gaps up to 30 px, such as the eyes). A prop cell is 1/10 of the head width (median over frames).
  - `decorate` grows the canvas to fit the props. With `fx`, the animation is re-timed onto a uniform timeline (`retime`, 12–36 frames) and particles make whole loops, so the GIF loops without a jump.
  - `mergeDeco(season, button, variant)`: no seasonal hat on variants that already have one (`HAS_HAT`); the button's prop wins over the seasonal one. The decoration is part of the `keyFrames` cache key.
- **Seasons** (`plugin/seasons.js`): `SEASONS` in priority order (first match wins; Brazilian Valentine's comes before Festa Junina). Easter uses Meeus' algorithm; Thanksgiving uses `nthWeekday(year, 11, Thursday, 4)`.
  - Region `auto` = time zone (BR/US lists), then language, else `both`.
  - Global prefs live in `plugin/prefs.js` → `<userData>/orca-deck/prefs.json` (`seasonal` off by default, `seasonRegion`, `seasonForce` for previews, `seasonWide`; keys are validated).
  - The Status panel uses fields **without `name`** (so they are not saved in the key settings) and calls `setPrefs` through the bridge. `app.checkSeason()` runs every 10 min and repaints everything when the theme changes.
- **Button mascots:** `BUTTON_MASCOTS` maps a shortcut glyph to a base animation plus a prop. Opt-in per key (`mascot`, off by default). When on, a tap does not flash the key, to avoid regenerating the GIF.

## Open Orca (`.launch`)

- `plugin/launcher.js`:
  - Windows: `%LOCALAPPDATA%\Programs\orca\Orca.exe` (and variants), detached spawn, `tasklist` to check whether Orca runs.
  - macOS: `open -a` and `pgrep -x Orca`.
  - Optional custom `path`.
- Tap: if Orca is running, focus it. Otherwise launch it, count `delay` seconds (0–60, default 4) with a ring on the key, then `focusOrca` (again 3 s later). The profile switch is done by Studio, through the profile's `App` field. Hold: focus.
- `style`: `logo` (the Orca logo from Orca's MIT repo, `ORCA_LOGO_PATH`, on waves, **no text**) or `mascot` (label "ABRIR ORCA" / "ABRINDO…").

## Keyboard input

- **Windows** (`plugin/input/win-input.ps1`): a persistent PowerShell worker using `user32`.
  - It focuses the `Orca` process before sending, and fails rather than type into another window.
  - Punctuation (`[ ] = - / ...`) is resolved through `VkKeyScan`, honoring the active layout (US/ABNT2).
  - Messages in the `.ps1` must be ASCII: the file has no BOM and PowerShell 5.1 reads it as ANSI.
- **macOS** (`plugin/input/mac-input.js`): `osascript` + System Events (`keystroke` for characters, `key code` for named keys).
  - Needs Accessibility permission for Ulanzi Studio.
  - Not yet tested on a real Mac.

## Art

- `plugin/orca-art.js` is the SVG design system: flat, high-contrast surfaces with one accent per state, friendly to the GIF palette. Keys are rendered to PNG/GIF off-thread by `libs/core/art-engine.js` + `render-worker.js` (resvg-wasm, omggif).
- Status accents: amber = needs you (Fleet counter), green = approve, red = deny/danger, cyan = done, violet = thinking, emerald = executing.
- Usage borders: yellow from 75 % used, red from 90 % (or an error with no data). The usage board uses the most-used provider shown.
- The Antigravity logo is the arch from Antigravity IDE's `extensions/agy/img/logo.svg`, with the app icon's gradient (`agentMark`, `logo: "antigravity"`).
- `scripts/make-readme-media.js` draws the README animations with an adaptive palette (`gif-tools.encodeGif`). The default run uses repo-owned art only; `--local` also renders the mascot and aquarium previews from the maintainer's local pack (see [CREDITS.md](CREDITS.md)).
