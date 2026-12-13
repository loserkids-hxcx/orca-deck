# Orca Deck — Ulanzi D200X × Orca

**English** · [Português (Brasil)](README.pt-BR.md)

A **Ulanzi Studio** plugin and ready-made presets that turn the **Ulanzi D200X** into a control deck for **[Orca](https://github.com/stablyai/orca)**, on **Windows and macOS**.

![Orca Deck on a D200X: live agent status, approve and deny keys, usage quotas, shortcuts, dials and a seasonal wide screen](docs/media/deck.gif)

<sub>Demo data. The animation goes through the three moments of a request: the agent is thinking, then running a tool, then waiting for you. At that point **Needs You** turns green (approve) and **Fleet** turns red (deny).</sub>

![The same 13 keys with the optional animated mascots, and the mascot parade walking across the wide screen](docs/media/deck-mascots.gif)

<sub>With the optional mascot pack: the keys come alive with animated mascots, and the wide screen gets the mascot parade.</sub>

## Features

- **Live agent status:** *Thinking*, *Executing* (with the tool name), *Needs you* and *Done*, animated.
- **Approve / deny from the deck:**
  - **Needs You** pulses green while an agent waits for you. **Tap** to approve once (Enter). **Hold** (1.5 s, adjustable) for *"yes, don't ask again this session"*.
  - **Fleet** shows counters for every workspace. While an agent is waiting, it becomes a red **DENY** key (Esc).
  - If the agent is in another workspace, both keys take you to it first.
  - Agents on an Orca server reached over SSH show up too. Its request is approved in one press while you are on that workspace (when it is the only one there with agents); otherwise a tap takes you there.
- **Usage quotas** for all **13 providers** Orca tracks: Claude, Codex, Gemini, OpenCode Go, Kimi, MiniMax, Grok, Antigravity, ZCode, Cursor, Copilot, Muse and DeepSeek.
  - Shows session, weekly and monthly windows, buckets, prepaid balance and the time until reset.
  - The border is a status: **yellow from 75 % used**, **red from 90 %**.
- **Open Agent:** keys with each AI's icon (Claude, Codex, OpenCode, Gemini and 30 more). Each key opens that agent in the active workspace, in chat or in a terminal.
- **Open Orca:** an animated key (the Orca logo riding the waves) that launches Orca. After a delay you choose, it switches the deck to the Orca preset. Put it on your default profile.
- **70+ Orca shortcuts** with the official Windows *and* macOS keymaps. Custom keys, typed prompts and macros are also supported.
- **Dials:** worktrees, tabs, terminal tabs, panes, changes, history, bot items and zoom.
- **App-linked preset:** the deck switches to the "Orca" profile by itself whenever Orca is in focus.
- **English or Portuguese:** keys, shortcuts and panels follow Ulanzi Studio's language (Studio in Portuguese = Portuguese keys, any other language = English). To pick another one, use **Orca Deck language** in any key's panel; it applies to every key at once.
- **Optional extras (off by default):** animated pixel mascots, seasonal outfits and wide-screen backgrounds. See [Mascots and wide screen](#mascots-and-the-wide-screen).

![Animated keys: thinking, executing, approve, deny and Open Orca](docs/media/keys.gif)

![All 13 keys of a D200X, with the Orca aquarium animated on the wide screen](docs/media/preview.gif)

## Requirements

- **Ulanzi Studio 3.x** with a **D200X** connected. Open Studio at least once before installing.
- **[Orca](https://github.com/stablyai/orca) installed** and signed in to the providers you use (Orca › Settings › Accounts).
- Nothing else: the installers use the Node.js that ships inside Ulanzi Studio. Any Node 18+ also works.

## Install

### Windows

```powershell
git clone https://github.com/loserkids-hxcx/orca-deck.git
cd orca-deck
powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1
```

### macOS

```bash
git clone https://github.com/loserkids-hxcx/orca-deck.git
cd orca-deck
chmod +x scripts/install-mac.sh && ./scripts/install-mac.sh
```

On macOS, allow Ulanzi Studio **once** so shortcuts can be typed: **System Settings › Privacy & Security › Accessibility**.

Then **restart Ulanzi Studio**: quit it from the tray icon (Windows) or the menu bar (Mac) and open it again.

The installer:
1. copies the plugin into Ulanzi Studio's `Plugins` folder;
2. builds a preset **for your machine**: your D200X, your clock/background on the wide screen and a key back to your default profile;
3. installs that preset, linked to Orca.

Options: `-Dev` / `--dev` (link instead of copy, for live edits), `-NoProfile` / `--no-profile`, `-Uninstall` / `--uninstall`.

### Linux

**Not supported.** Ulanzi Studio is only released for Windows 10+ and macOS 12+, and this plugin runs inside Studio. Orca's Linux shortcuts match the Windows map (`Mod` = Ctrl), so the plugin's keymap would already fit a future Linux build of Studio. Only a keyboard backend would be missing.

### Manual install (no clone)

Ulanzi Studio has no "install plugin from file" button: it only lists Store plugins. A local plugin is just a folder inside Studio's `Plugins` folder. Quit Ulanzi Studio first, then run the command **in your own user, not as Administrator / with sudo** (an elevated shell installs into the admin account's folder):

**1. Plugin**, one command:

Windows (PowerShell):
```powershell
$dst = "$env:APPDATA\Ulanzi\UlanziDeck\Plugins"; $zip = "$env:TEMP\orcadeck.zip"; New-Item -ItemType Directory -Force $dst | Out-Null; curl.exe -fsSL -o $zip "https://github.com/loserkids-hxcx/orca-deck/releases/latest/download/com.ulanzi.orcadeck.ulanziPlugin.zip"; tar -xf $zip -C $dst; Remove-Item $zip; Write-Host "Installed to: $dst\com.ulanzi.orcadeck.ulanziPlugin"
```

macOS (Terminal):
```bash
D=~/Library/Application\ Support/Ulanzi/UlanziDeck/Plugins; mkdir -p "$D" && curl -fsSL -o /tmp/orcadeck.zip "https://github.com/loserkids-hxcx/orca-deck/releases/latest/download/com.ulanzi.orcadeck.ulanziPlugin.zip" && unzip -oq /tmp/orcadeck.zip -d "$D" && rm /tmp/orcadeck.zip && echo "Installed to: $D/com.ulanzi.orcadeck.ulanziPlugin"
```

By hand instead: download `com.ulanzi.orcadeck.ulanziPlugin.zip` from the [latest release](https://github.com/loserkids-hxcx/orca-deck/releases/latest), extract it, and move the `com.ulanzi.orcadeck.ulanziPlugin` folder **that contains `manifest.json`** into `%APPDATA%\Ulanzi\UlanziDeck\Plugins` (Windows) or `~/Library/Application Support/Ulanzi/UlanziDeck/Plugins` (macOS). Watch out for Windows "Extract All", which adds one extra folder level.

**2. Preset:** download `Orca.ulanziDeckProfile` (Windows) or `Orca-Mac.ulanziDeckProfile` (macOS) and import it in Studio's profile list, **without unzipping**. It is the same format Studio uses when you export a profile.

**3.** Open Ulanzi Studio again.

The generic presets carry no data from any machine. When importing, pick your device. If the preset is already installed, remove it first: Studio refuses to import over an existing one. If the automatic switch does not happen, link the Orca app in the profile settings in Studio. On macOS, also allow Ulanzi Studio under **Accessibility** (see above).

### Using an AI agent to install

[AGENTS.md](AGENTS.md) has step-by-step instructions written for coding agents (Claude Code, Codex, Orca agents…). Ask yours to *"install Orca Deck following AGENTS.md"*.

## Preset layout

| | col 0 | col 1 | col 2 | col 3 | col 4 |
|---|---|---|---|---|---|
| **row 0** | Agent status | Needs You (approve) | Fleet (deny) | Quota (auto) | Usage board |
| **row 1** | Chat / Terminal | Interrupt | Claude (chat) | Search all | New workspace |
| **row 2** | New terminal | Split → | Git | *wide screen (system)* | |
| **row 3** | Default profile | OpenCode (terminal) | Dial: worktrees | Dial: tabs | Dial: volume |

Every key can be changed in Studio: drag another action or change the command in the side panel.

Notes about Orca:
- **Chat / Terminal** (`Ctrl+Shift+F11` / `Cmd+Shift+J`) only toggles agents opened in a **terminal tab**. A native chat session has no shortcut or API for "continue in terminal". Use **Open Agent** with the *Terminal* surface instead.
- The **Terminals** dial (`Ctrl+PageUp/PageDown`) only cycles terminal tabs. Pressing it creates a new terminal.
- *"Accept for this session"* (hold on Needs You) sends option **2**, the session option of Claude Code, Codex and Gemini CLI in the terminal. Orca's native chat has no key for it: tap still approves there.

## Mascots and the wide screen

### Wide-screen backgrounds

The D200X wide screen (key `3_2`) belongs to the system: Studio draws your clock on top of a background GIF, and plugins cannot draw there. Orca Deck can **swap that GIF file**. Studio picks the new file up the next time the profile loads, for example when you switch back to Orca.

**Seasonal background** (optional, off by default): in the Status key panel, set *"Fundo da tela larga nas datas"* to *"Meu fundo + efeito da data"*. On each holiday your own background gets the date's effect. The original comes back when the holiday ends.

| | | |
|---|---|---|
| ![Christmas snow](docs/media/wide-christmas.gif) | ![New Year fireworks](docs/media/wide-newyear.gif) | ![Halloween bats](docs/media/wide-halloween.gif) |
| ![Valentine's / Dia dos Namorados hearts](docs/media/wide-valentine.gif) | ![Festa Junina bunting](docs/media/wide-junina.gif) | ![St. Patrick's Day shamrocks](docs/media/wide-stpatrick.gif) |

<sub>Shown over a neutral demo background with a demo clock. On your deck the effect goes over your own background and Studio's clock.</sub>

Other backgrounds you can generate on your machine:

- **Mascot parade** (the wide screen at the top of this page): `node scripts/make-parade.js` (add `--season auto` for holiday outfits) creates `orca-deck/mascot-parade.gif`. Choose it as the background in Studio, or pick the *"Holiday parade"* seasonal mode. Needs the mascot pack.
- **Orca aquarium** (the wide screen in the key overview above): `node scripts/make-aquarium.js` renders the orca.dev screensaver into `orca-deck/orca-aquarium.gif` (use `--scale 2` for chunkier pixels). The animation is downloaded from orca.dev when you run it.
- **Activity mascot over your background** (experimental, off by default): the mascot of the agent's current activity, composed in a corner of your background.

**New pages:** with Ulanzi Studio **closed**, `node scripts/fill-wide-pages.js` copies the main page's wide-screen background to the Orca profile pages that have none. Use `--dry-run` to preview. Backups go to `orca-deck/page-backups`.

The settings panels in Studio are currently in Portuguese; option names are quoted here as they appear.

The `orca-deck` data folder is `%APPDATA%\orca-deck` (Windows) or `~/Library/Application Support/orca-deck` (macOS).

### Mascots (optional)

The pixel mascots come from **[Mascot Studio](https://github.com/Harriszed/mascot-studio)**, an unofficial community project. The Claude character belongs to Anthropic, and that project grants no redistribution license. So Orca Deck **does not ship them**: you copy them from your own clone, and they stay on your computer.

```bash
git clone --depth 1 https://github.com/Harriszed/mascot-studio.git
git clone --depth 1 https://github.com/Harriszed/claude-desktop-pet.git   # optional: more idle animations
node scripts/import-mascots.js mascot-studio claude-desktop-pet
```

No script from the clones is executed. The `.gif` files are copied, and the pixel-art SVGs of claude-desktop-pet are read as text and converted.

Once imported, the mascot follows the agent on the **Status** and **Needs You** keys: thinking, running commands, reading, writing, searching, waiting for you, done or asleep. Each state rotates through several animations, so the deck never looks the same twice.

![Everyday mascots: thinking, in the terminal, writing, on the web, done and asleep](docs/media/mascots-everyday.gif)

| Orca activity | Mascot | Rotates with |
|---|---|---|
| No agents | `idle` | `idle-breathe`, `idle-look-around`, `gag-dance`, `gag-coffee`, `gag-robot`, `idle-wizard-hat` |
| Thinking | `thinking` | `thinking-wizard-hat`, `gag-buffering`, `gag-tokens`, `gag-hallucinate`, `gag-context` |
| Bash / terminal | `running-commands` | `running-commands-sunglasses`, `gag-deploy`, `server-running` |
| Edit / Write | `writing` | `writing-sunglasses`, `typing`, `gag-prompt` |
| Read | `reading` | `reading-wizard-hat` |
| Grep / Glob · Web · Subagents · Other tool | `searching-code` · `searching-web` · `directing-helpers` · `using-tool` | |
| Needs you | `waiting-for-you` (standby: `walking`, `idle-look-around`, `idle-breathe`) | |
| Done | `done` | `greeting-crown`, `gag-dance` |
| Orca closed | `asleep` | `asleep-nightcap`, `gag-nap` |

Other mascot options:
- **Seasonal outfits** (off by default, Status key panel): a hat, a prop and an effect on every mascot key on these dates.

  | Holiday | When | Look |
  |---|---|---|
  | Christmas | Dec 1–26 | Santa hat, snow |
  | New Year | Dec 27–Jan 2 | Party hat, fireworks |
  | Easter | Easter week (computed) | Bunny ears, egg, pastel confetti |
  | St. Patrick's Day | Mar 15–17 | Green top hat, shamrocks |
  | Valentine's Day | **US** Feb 12–14 · **Brazil** (Dia dos Namorados) Jun 10–12 | Heart headband, rising hearts |
  | Festa Junina | June (Brazil) | Straw hat, bunting |
  | Halloween | Oct 25–31 | Witch hat, pumpkin, bats |
  | Thanksgiving | US, around the 4th Thursday of November | Pilgrim hat, falling leaves |

  The region follows your time zone and language, or you can pick Brazil, US or both.

  ![Seasonal outfits: Christmas, New Year, Easter, Festa Junina, Halloween and Valentine's Day](docs/media/mascots-seasonal.gif)
- **Mascots on shortcut keys** (off by default, per key): the mascot holds an object tied to the command. Examples: a stop sign and whistle for *Interrupt*, a magnifier for *Search*, a floppy disk for *Save*, a wrench for *Settings*. The **Open Orca** key and the **Deny** mode of **Fleet** can use the mascot too.

Building a deck is half the fun: pick which keys get a mascot, give *Interrupt* a referee with a whistle, let *Search* hold a magnifier, and let the holidays dress everyone up.

The props, hats and effects are Orca Deck's own pixel art (`plugin/mascot-deco.js`, MIT).

## How it works (and why it is safe)

Orca exposes a **local runtime**, the same one the `orca` CLI uses: a named pipe on Windows or a unix socket on macOS. It is protected by a token that Orca writes to `orca-runtime.json` in the user's data folder.

The plugin:
- reads that file **at run time, on each user's machine**. No token is ever in the repo, in a preset or in a log;
- talks **only** to that local channel: no network, no cloud;
- calls read methods (`worktree.ps`, `accounts.list`), plus `worktree.activate` (the same as clicking a workspace) and `agent.launch` (the Open Agent keys);
- drops prompts, messages, paths and account e-mails. Only states, tool names and usage numbers reach the keys;
- never sees provider credentials: accounts are connected **in Orca only**.

See [SECURITY.md](SECURITY.md).

## Development

```bash
npm run assets     # regenerate key PNGs + the panel's shortcut catalog
npm run media      # regenerate the README animations (docs/media)
npm run check      # manifest/asset validation + secret scan, then the smoke tests
npm run profiles   # build your personal preset into dist/ (profiles:install to install it)
npm run package    # release bundle in dist/release (plugin + generic presets)
```

No npm install is needed: there are no dependencies. Without a global Node, run the scripts with Studio's Node, `C:\Program Files (x86)\Ulanzi Studio\nodejs\node.exe`. After editing the plugin, restart Ulanzi Studio. The plugin log is `plugin/com.ulanzi.orcadeck.ulanziPlugin/debug.log` (git-ignored).

Internals, protocol notes and design decisions: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```text
plugin/com.ulanzi.orcadeck.ulanziPlugin/   the Ulanzi Studio plugin (manifest, actions, art, panels)
scripts/                                   installers, assets, validation, tests, presets, packaging
docs/                                      README media and architecture notes
```

## License and credits

[MIT](LICENSE). Unofficial project, not affiliated with Orca (Lovecast Inc.), Ulanzi or Anthropic. The Orca logo comes from the [Orca repository](https://github.com/stablyai/orca) (MIT). Agent and provider logos belong to their owners and are used only to identify them. The mascot and aquarium artwork in the README previews is not ours and is not part of the plugin; see [docs/CREDITS.md](docs/CREDITS.md).

---

## 🍻 Buy Me a Cold One!

If this tool made your dev life a little easier, consider tossing a few bucks my way so I can grab a cold beer after pushing commits. Any amount helps and keeps this project alive!

[![Donate using Liberapay](https://liberapay.com/assets/widgets/donate.svg)](https://en.liberapay.com/loserkids/donate)

> **Note:** You can easily set a one-time donation by canceling the renewal right after your first payment!
