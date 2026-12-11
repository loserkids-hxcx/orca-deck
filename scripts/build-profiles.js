"use strict";

/**
 * Builds the Ulanzi Studio presets (profiles) for Orca Deck — one per OS, linked to the Orca app
 * so the D200X switches to them automatically while Orca is focused.
 *
 *   node scripts/build-profiles.js                 personalised preset for THIS machine (dist/profiles/)
 *   node scripts/build-profiles.js --install       ...and copy it into Ulanzi Studio's ProfilesV2
 *   node scripts/build-profiles.js --generic       shareable presets for Windows AND macOS (dist/release/)
 *
 * Personalised = your D200X device id, your clock/background in 3_2, a "back to default profile" key.
 * Generic      = no device id, no user paths, no personal data: safe to publish and import anywhere.
 *
 * D200X rules: 3_2 is the system clock/background slot, 4_2 does not exist, dials are 2_3 / 3_3 / 4_3.
 * IDs are deterministic, so re-running replaces the same preset instead of duplicating it.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { REPO_ROOT, PLUGIN_ROOT, DIST } = require("./paths");
const { buildZip, collectEntries } = require("./lib/zip");
const { ArtEngine } = require(path.join(PLUGIN_ROOT, "libs/core/art-engine"));
const { profileIconSvg } = require(path.join(PLUGIN_ROOT, "plugin/orca-art"));

const MANIFEST = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, "manifest.json"), "utf8"));
const PLUGIN_REF = { Name: MANIFEST.Name, UUID: MANIFEST.UUID, Version: MANIFEST.Version };
const STATE_IMAGE = Object.fromEntries(MANIFEST.Actions.map((a) => [a.UUID.split(".").pop(), { file: a.States[0].Image, name: a.States[0].Name }]));

const KEYPAD = new Set(["0_0", "0_1", "0_2", "0_3", "1_0", "1_1", "1_2", "1_3", "2_0", "2_1", "2_2", "3_0", "3_1", "3_2", "4_0", "4_1"]);
const DIALS = new Set(["2_3", "3_3", "4_3"]);

const TARGETS = {
  win: { name: "Orca", app: () => winOrcaPath(), studioDir: () => path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "Ulanzi", "UlanziDeck") },
  mac: { name: "Orca (Mac)", app: () => macOrcaPath(), studioDir: () => path.join(os.homedir(), "Library", "Application Support", "Ulanzi", "UlanziDeck") },
};

function winOrcaPath() {
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  const real = path.join(local, "Programs", "orca", "Orca.exe");
  return { real, generic: "%LOCALAPPDATA%\\Programs\\orca\\Orca.exe" };
}

function macOrcaPath() {
  const user = path.join(os.homedir(), "Applications", "Orca.app");
  const real = process.platform === "darwin" && fs.existsSync(user) ? user : "/Applications/Orca.app";
  return { real, generic: "/Applications/Orca.app" };
}

function guid(seed) {
  const h = crypto.createHash("sha1").update(`orca-deck:${seed}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
  } catch {
    return null;
  }
}

/** Device id, default profile and the user's own 3_2 clock — read from the local Studio install. */
function detectStudio(studioDir, ownIds) {
  const info = { deviceUuid: "", defaultProfile: null, clock: null };
  const profilesDir = path.join(studioDir, "ProfilesV2");
  const setting = readJson(path.join(studioDir, "Config", "setting_source.json"));
  const dev = setting?.Devices?.find((d) => d.DeviceType === "D200X") || setting?.Devices?.[0];
  if (dev?.CurrentDevice) info.deviceUuid = dev.CurrentDevice;
  if (!fs.existsSync(profilesDir)) return info;

  const profiles = [];
  for (const dir of fs.readdirSync(profilesDir)) {
    if (!dir.endsWith(".ulanziProfile") || ownIds.has(dir.replace(/\.ulanziProfile$/, ""))) continue;
    const top = readJson(path.join(profilesDir, dir, "manifest.json"));
    if (!top || top.Device?.Model !== "D200X") continue;
    profiles.push({ dir, top });
    if (!info.deviceUuid && top.Device?.UUID) info.deviceUuid = top.Device.UUID;
    if (top.Name === (dev?.CurrentProfile || "Default Profile") || (!info.defaultProfile && !top.App)) {
      info.defaultProfile = { name: top.Name, uuid: dir.replace(/\.ulanziProfile$/, "") };
    }
  }
  const defDir = info.defaultProfile ? `${info.defaultProfile.uuid}.ulanziProfile` : "";
  profiles.sort((a, b) => (b.dir === defDir) - (a.dir === defDir));
  for (const { dir, top } of profiles) {
    for (const pageId of [...new Set([top.Pages?.Current, ...(top.Pages?.Pages || [])].filter(Boolean))]) {
      if (info.clock) break;
      const pageDir = path.join(profilesDir, dir, "Profiles", pageId);
      const slot = readJson(path.join(pageDir, "manifest.json"))?.Controllers?.find((c) => c.Type === "Keypad")?.Actions?.["3_2"];
      const rel = slot?.ViewParam?.[0]?.IconRel;
      if (slot?.Action === "com.ulanzi.ulanzideck.smallwindow.window" && rel && fs.existsSync(path.join(pageDir, rel))) {
        info.clock = { param: slot.ActionParam || {}, file: path.join(pageDir, rel) };
      }
    }
  }
  return info;
}

// ---------------------------------------------------------------- action builders

function iconPath(ctx, imgName) {
  return ctx.generic ? "" : path.join(ctx.installPageDir, "Images", imgName).replace(/\\/g, "/");
}

function plugin(ctx, coord, kind, params = {}, { image = "", tag = kind } = {}) {
  const st = STATE_IMAGE[kind];
  if (!st) throw new Error(`Unknown action kind: ${kind}`);
  const imgName = `orca_${tag}.png`;
  ctx.images.set(imgName, path.join(PLUGIN_ROOT, image || st.file));
  return {
    Action: `${MANIFEST.UUID}.${kind}`,
    ActionID: guid(`${ctx.key}:${coord}`),
    ActionParam: params,
    LinkedTitle: true,
    Name: st.name,
    Plugin: PLUGIN_REF,
    State: 0,
    ViewParam: [{ Icon: iconPath(ctx, imgName), IconRel: `Images/${imgName}`, Name: st.name }],
  };
}

const cmd = (ctx, coord, command, extra = {}) => plugin(ctx, coord, "shortcut", { mode: "command", command, focusOrca: true, ...extra });
const dial = (ctx, coord, preset) => plugin(ctx, coord, "dial", { preset });
const agent = (ctx, coord, id, surface) =>
  plugin(ctx, coord, "agent", { agent: id, surface, label: "", prompt: "", delivery: "submit" }, { image: `assets/presets/agent-${id}-${surface}.png`, tag: `agent_${id}` });

function clockSlot(ctx, studio) {
  const view = { Icon: "" };
  let param = { SmallViewMode: 200 };
  if (studio.clock) {
    const imgName = `clock${path.extname(studio.clock.file) || ".png"}`;
    ctx.images.set(imgName, studio.clock.file);
    param = studio.clock.param;
    view.Icon = iconPath(ctx, imgName);
    view.IconRel = `Images/${imgName}`;
  }
  return { Action: "com.ulanzi.ulanzideck.smallwindow.window", ActionID: guid(`${ctx.key}:3_2`), ActionParam: param, LinkedTitle: true, Name: "Background", Plugin: {}, ViewParam: [view] };
}

function backToDefault(ctx, studio) {
  if (!studio.defaultProfile) return cmd(ctx, "0_3", "quickOpen");
  return {
    Action: "com.ulanzi.ulanzideck.page.switch",
    ActionID: guid(`${ctx.key}:0_3`),
    ActionParam: { Profile: studio.defaultProfile.name, ProfileUUID: studio.defaultProfile.uuid },
    LinkedTitle: true,
    Name: "Alternar Perfil",
    Plugin: { Name: "Página", UUID: "com.ulanzi.deck.page", Version: "1.0" },
    ViewParam: [{ IconRel: "", Text: "PERFIL\nPADRÃO" }],
  };
}

function volumeDial(ctx) {
  return {
    Action: "com.ulanzi.ulanzideck.system.multimedia",
    ActionID: guid(`${ctx.key}:4_3`),
    ActionParam: { knob_press: { Hotkey: "Volumn_Mute" }, knob_rotate_left: { Hotkey: "Volumn_Down" }, knob_rotate_right: { Hotkey: "Volumn_Up" } },
    LinkedTitle: true,
    Name: "Multimídia",
    Plugin: { Name: "Sistema", UUID: "com.ulanzi.deck.system", Version: "1.0" },
    ViewParam: [{ IconRel: "" }],
  };
}

/**
 *  col→   0               1               2               3               4
 *  row0   Agent status    Needs you       Fleet           Usage (auto)    Usage board
 *  row1   Chat/Terminal   Interrupt       Claude (chat)   Search all      New workspace
 *  row2   New terminal    Split right     Source control  [clock 3_2]
 *  row3   Default profile OpenCode (term) (dial 2_3)      (dial 3_3)      (dial 4_3)
 */
function layout(ctx, studio) {
  return {
    keys: {
      "0_0": plugin(ctx, "0_0", "status", { scope: "all" }),
      "1_0": plugin(ctx, "1_0", "needsyou", { tapAction: "smart", holdAction: "interrupt" }),
      "2_0": plugin(ctx, "2_0", "fleet"),
      "3_0": plugin(ctx, "3_0", "usage", { provider: "auto", window: "peak" }),
      "4_0": plugin(ctx, "4_0", "usageboard", { show: "connected" }),
      "0_1": cmd(ctx, "0_1", "toggleChat"),
      "1_1": cmd(ctx, "1_1", "interrupt"),
      "2_1": agent(ctx, "2_1", "claude", "chat"),
      "3_1": cmd(ctx, "3_1", "searchEverything"),
      "4_1": cmd(ctx, "4_1", "createWorkspace"),
      "0_2": cmd(ctx, "0_2", "newTerminal"),
      "1_2": cmd(ctx, "1_2", "splitRight"),
      "2_2": cmd(ctx, "2_2", "sourceControl"),
      "3_2": clockSlot(ctx, studio),
      "0_3": backToDefault(ctx, studio),
      "1_3": agent(ctx, "1_3", "opencode", "terminal"),
    },
    dials: {
      "2_3": dial(ctx, "2_3", "worktrees"),
      "3_3": dial(ctx, "3_3", "tabs"),
      "4_3": volumeDial(ctx),
    },
  };
}

function validatePage(page, name) {
  const keypad = page.Controllers.find((c) => c.Type === "Keypad").Actions;
  const encoder = page.Controllers.find((c) => c.Type === "Encoder").Actions;
  for (const c of Object.keys(keypad)) if (!KEYPAD.has(c)) throw new Error(`${name}: illegal keypad coord ${c}`);
  for (const c of Object.keys(encoder)) if (!DIALS.has(c)) throw new Error(`${name}: illegal dial coord ${c}`);
  if (keypad["3_2"]?.Action !== "com.ulanzi.ulanzideck.smallwindow.window") throw new Error(`${name}: 3_2 must stay the clock slot`);
  const ids = new Set();
  for (const a of [...Object.values(keypad), ...Object.values(encoder)]) {
    if (ids.has(a.ActionID)) throw new Error(`${name}: duplicate ActionID`);
    ids.add(a.ActionID);
  }
}

async function buildOne(engine, osKey, { generic, outDir }) {
  const target = TARGETS[osKey];
  const profileId = guid(`${osKey}:profile`);
  const folderName = `${profileId}.ulanziProfile`;
  const studioDir = target.studioDir();
  const studio = generic ? { deviceUuid: "", defaultProfile: null, clock: null } : detectStudio(studioDir, new Set([guid("win:profile"), guid("mac:profile")]));
  const outProfile = path.join(outDir, folderName);
  fs.rmSync(outProfile, { recursive: true, force: true });

  const pageId = guid(`${osKey}:page1`);
  const ctx = { key: osKey, generic, images: new Map(), installPageDir: path.join(studioDir, "ProfilesV2", folderName, "Profiles", pageId) };
  const { keys, dials } = layout(ctx, studio);
  const page = { Controllers: [{ Actions: dials, Type: "Encoder" }, { Actions: keys, Type: "Keypad" }], Icon: "", Name: "" };
  validatePage(page, target.name);

  const pageDir = path.join(outProfile, "Profiles", pageId);
  fs.mkdirSync(path.join(pageDir, "Images"), { recursive: true });
  fs.mkdirSync(path.join(pageDir, "Files"), { recursive: true });
  for (const [img, src] of ctx.images) fs.copyFileSync(src, path.join(pageDir, "Images", img));
  fs.writeFileSync(path.join(pageDir, "manifest.json"), JSON.stringify(page), "utf8");

  const iconB64 = await engine.renderPngBase64(profileIconSvg(48));
  fs.writeFileSync(path.join(outProfile, "icon_orca.png"), Buffer.from(iconB64.split(",")[1], "base64"));

  const app = target.app();
  const top = {
    App: generic ? app.generic : app.real,
    Device: { Model: "D200X", UUID: studio.deviceUuid },
    Icon: "icon_orca.png",
    Name: target.name,
    Pages: { Current: pageId, Pages: [pageId] },
    Version: 2,
  };
  fs.writeFileSync(path.join(outProfile, "manifest.json"), JSON.stringify(top), "utf8");

  const zip = buildZip(collectEntries(outProfile, folderName));
  // Same format Ulanzi Studio uses for its own exports: "#Version: 2\n" + zip with <id>.ulanziProfile/ at the root.
  const safe = target.name.replace(/[^\w]+/g, "-").replace(/-+$/, "");
  fs.writeFileSync(path.join(outDir, `${safe}.ulanziDeckProfile`), Buffer.concat([Buffer.from("#Version: 2\n", "ascii"), zip]));
  console.log(`Built "${target.name}" (${generic ? "generic" : "personalised"}) -> ${path.relative(REPO_ROOT, outProfile)}  App: ${top.App}`);
  if (!generic) {
    console.log(`  device: ${studio.deviceUuid ? "detected" : "NOT FOUND (empty)"} · clock 3_2: ${studio.clock ? "reused from your profile" : "Studio default"} · 0_3: ${studio.defaultProfile ? `back to "${studio.defaultProfile.name}"` : "Go to file"}`);
  }
  return { folderName, outProfile, studioDir, name: target.name };
}

async function main() {
  const generic = process.argv.includes("--generic");
  const install = process.argv.includes("--install");
  const osKey = process.platform === "darwin" ? "mac" : "win";
  const outDir = path.join(DIST, generic ? "release" : "profiles");
  fs.mkdirSync(outDir, { recursive: true });

  const engine = new ArtEngine();
  const built = [];
  try {
    for (const k of generic ? ["win", "mac"] : [osKey]) built.push(await buildOne(engine, k, { generic, outDir }));
  } finally {
    engine.stop();
  }

  if (install) {
    if (generic) throw new Error("--install uses the personalised build; drop --generic");
    for (const b of built) {
      const dest = path.join(b.studioDir, "ProfilesV2", b.folderName);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.rmSync(dest, { recursive: true, force: true });
      fs.cpSync(b.outProfile, dest, { recursive: true });
      console.log(`Installed "${b.name}" -> ProfilesV2/${b.folderName}`);
    }
    console.log("Restart Ulanzi Studio to load the preset.");
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
