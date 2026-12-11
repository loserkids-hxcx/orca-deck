"use strict";

/**
 * Copies the wide-screen background (key 3_2 "Window view": mode + GIF) of a profile's main page
 * to every other page of that profile that has no GIF background yet (new pages start empty).
 *
 *   node scripts/fill-wide-pages.js [--dry-run] [--profile <name>] [--overwrite]
 *
 *   default      profiles that use Orca Deck (any page with an Orca Deck key)
 *   --profile    only the profile with this name (e.g. "VSCode"), Orca Deck or not
 *   --overwrite  also replace pages that already have a different GIF background
 *
 * Ulanzi Studio keeps profiles in memory and rewrites them, so this only runs while the Studio is
 * CLOSED. Every manifest it changes is backed up to <user data>/orca-deck/page-backups/<time>/.
 */

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { PLUGIN_ROOT } = require("./paths");
const { userDataDir } = require(path.join(PLUGIN_ROOT, "plugin/mascots"));
const { studioDir } = require(path.join(PLUGIN_ROOT, "plugin/wide-screen"));

const has = (f) => process.argv.includes(`--${f}`);
function arg(name, dflt) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
}
const DRY = has("dry-run");
const ONLY = arg("profile", "");
const OVERWRITE = has("overwrite");
const WINDOW_ACTION = "com.ulanzi.ulanzideck.smallwindow.window";
const ORCA_PREFIX = "com.loserkids.deck.orca.";

function studioRunning() {
  try {
    if (process.platform === "win32") {
      return /UlanziDeck\.exe/i.test(execFileSync("tasklist", ["/FI", "IMAGENAME eq UlanziDeck.exe", "/NH"], { encoding: "utf8" }));
    }
    if (process.platform === "darwin") {
      execFileSync("pgrep", ["-f", "Ulanzi Studio"], { stdio: "ignore" });
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const keypad = (m) => (m.Controllers || []).find((c) => c.Type === "Keypad");
const gifOf = (slot) => (slot?.Action === WINDOW_ACTION && /\.gif$/i.test(slot?.ViewParam?.[0]?.IconRel || "") ? slot.ViewParam[0].IconRel : "");

function main() {
  if (studioRunning() && !DRY) {
    console.error("Close Ulanzi Studio first (it keeps profiles in memory and would overwrite the change). Or use --dry-run.");
    process.exit(1);
  }
  const base = path.join(studioDir(), "ProfilesV2");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupRoot = path.join(userDataDir(), "page-backups", stamp);
  let changed = 0;

  for (const prof of fs.readdirSync(base).filter((d) => d.endsWith(".ulanziProfile"))) {
    const profDir = path.join(base, prof);
    let pm;
    try {
      pm = readJson(path.join(profDir, "manifest.json"));
    } catch {
      continue;
    }
    const pageIds = pm.Pages?.Pages || [];
    if (pageIds.length < 2) continue;
    const pages = pageIds.map((id) => {
      const dir = path.join(profDir, "Profiles", id);
      let m = null;
      try {
        m = readJson(path.join(dir, "manifest.json"));
      } catch {}
      return { id, dir, m };
    });
    if (ONLY ? pm.Name !== ONLY : !pages.some((p) => p.m && JSON.stringify(p.m).includes(ORCA_PREFIX))) continue;

    // source: the first page (in Studio order) that has a GIF background
    const src = pages.find((p) => p.m && gifOf(keypad(p.m)?.Actions?.["3_2"]));
    if (!src) {
      console.log(`${pm.Name}: no page with a GIF background on 3_2 - skipped`);
      continue;
    }
    const srcSlot = keypad(src.m).Actions["3_2"];
    const srcGif = path.join(src.dir, gifOf(srcSlot));
    const srcBuf = fs.readFileSync(srcGif);

    for (const p of pages) {
      if (p === src) continue;
      const slot = p.m && keypad(p.m)?.Actions?.["3_2"];
      const cur = gifOf(slot);
      if (cur && !OVERWRITE) continue;
      if (cur && OVERWRITE) {
        try {
          if (fs.readFileSync(path.join(p.dir, cur)).equals(srcBuf)) continue;
        } catch {}
      }
      const name = `${crypto.randomUUID()}.gif`;
      const rel = `Images/${name}`;
      const newSlot = {
        ...JSON.parse(JSON.stringify(srcSlot)),
        ActionID: slot?.ActionID || crypto.randomUUID(),
        ViewParam: [{ ...(srcSlot.ViewParam?.[0] || {}), Icon: path.join(p.dir, rel).replace(/\\/g, "/"), IconRel: rel }],
      };
      console.log(`${pm.Name} / page ${p.id}${p.m ? "" : " (not saved by the Studio yet: creating it)"} <- background of page ${src.id}`);
      if (DRY) continue;
      if (p.m) {
        const b = path.join(backupRoot, prof, p.id);
        fs.mkdirSync(b, { recursive: true });
        fs.copyFileSync(path.join(p.dir, "manifest.json"), path.join(b, "manifest.json"));
      }
      const m = p.m || { Controllers: [{ Type: "Encoder", Actions: {} }, { Type: "Keypad", Actions: {} }], Icon: "", Name: "" };
      let kp = keypad(m);
      if (!kp) m.Controllers.push((kp = { Type: "Keypad", Actions: {} }));
      kp.Actions ||= {};
      kp.Actions["3_2"] = newSlot;
      fs.mkdirSync(path.join(p.dir, "Images"), { recursive: true });
      fs.writeFileSync(path.join(p.dir, rel), srcBuf);
      fs.writeFileSync(path.join(p.dir, "manifest.json"), JSON.stringify(m));
      changed++;
    }
  }
  if (DRY) console.log("(dry run: nothing written)");
  else console.log(changed ? `${changed} page(s) updated. Backups: ${backupRoot}. Start Ulanzi Studio again.` : "Nothing to do.");
}

main();
