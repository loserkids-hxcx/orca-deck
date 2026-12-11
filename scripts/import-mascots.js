"use strict";

/**
 * Copy the mascot animations from YOUR clones into the Orca Deck user data folder.
 *
 *   git clone --depth 1 https://github.com/Harriszed/mascot-studio.git
 *   git clone --depth 1 https://github.com/Harriszed/claude-desktop-pet.git   (optional, extra idles)
 *   node scripts/import-mascots.js path/to/mascot-studio [path/to/claude-desktop-pet]
 *
 * Mascot Studio:      public/mascot/gifs/*.gif are copied as they are.
 * claude-desktop-pet: docs/gifs/*.gif are copied; assets/*.svg (frame-based pixel art) are
 *                     converted to GIF for the animations that have no GIF anywhere
 *                     (e.g. idle-breathe, idle-look-around).
 *
 * Both are unofficial community projects; the Claude character belongs to Anthropic and no
 * redistribution license is granted for the artwork. That is why Orca Deck never bundles these
 * files: they stay on your machine (Windows: %APPDATA%\orca-deck\mascot,
 * macOS: ~/Library/Application Support/orca-deck/mascot).
 * Nothing from the clones is executed; GIFs are validated and SVGs are parsed as text.
 */

const fs = require("node:fs");
const path = require("node:path");
const { PLUGIN_ROOT } = require("./paths");
const { userDataDir, FALLBACK, VARIANTS, PARADE } = require(path.join(PLUGIN_ROOT, "plugin/mascots"));
const { gifSize } = require(path.join(PLUGIN_ROOT, "plugin/gif-tools"));
const { petSvgToGif } = require(path.join(PLUGIN_ROOT, "plugin/pet-svg"));

const sources = process.argv.slice(2);
if (!sources.length) {
  console.error("usage: node scripts/import-mascots.js <mascot-studio clone> [claude-desktop-pet clone]");
  process.exit(2);
}

const hasExt = (d, ext) => {
  try {
    return fs.statSync(d).isDirectory() && fs.readdirSync(d).some((f) => f.endsWith(ext));
  } catch {
    return false;
  }
};
const gifDirs = [];
const svgDirs = [];
for (const src of sources) {
  for (const d of [path.join(src, "public", "mascot", "gifs"), path.join(src, "docs", "gifs"), src]) if (hasExt(d, ".gif")) gifDirs.push(d);
  for (const d of [path.join(src, "assets"), src]) if (hasExt(d, ".svg")) svgDirs.push(d);
}
if (!gifDirs.length && !svgDirs.length) {
  console.error(`No GIFs/SVGs found in: ${sources.join(", ")}`);
  process.exit(1);
}

// only the animations Orca Deck uses (plain + fluid variants)
const wanted = new Set([...Object.values(FALLBACK).flat(), ...Object.values(VARIANTS).flat(), ...PARADE]);
const dest = path.join(userDataDir(), "mascot");
fs.mkdirSync(dest, { recursive: true });
const present = (name) => fs.existsSync(path.join(dest, `${name}-fluid.gif`)) || fs.existsSync(path.join(dest, `${name}.gif`));

let copied = 0;
for (const dir of gifDirs) {
  for (const f of fs.readdirSync(dir)) {
    const m = /^([a-z-]+?)(-fluid)?\.gif$/.exec(f);
    if (!m || !wanted.has(m[1])) continue;
    const buf = fs.readFileSync(path.join(dir, f));
    if (!gifSize(buf)) continue;
    fs.writeFileSync(path.join(dest, f), buf);
    copied++;
  }
}

let converted = 0;
for (const dir of svgDirs) {
  for (const f of fs.readdirSync(dir)) {
    const m = /^([a-z-]+)\.svg$/.exec(f);
    if (!m || !wanted.has(m[1]) || present(m[1])) continue;
    try {
      const r = petSvgToGif(fs.readFileSync(path.join(dir, f), "utf8"));
      fs.writeFileSync(path.join(dest, `${m[1]}.gif`), r.gif);
      converted++;
      console.log(`  converted ${f} -> ${m[1]}.gif (${r.frames} frames, ${(r.ms / 1000).toFixed(1)}s)`);
    } catch (err) {
      console.log(`  skipped ${f}: ${err.message}`);
    }
  }
}

fs.writeFileSync(
  path.join(dest, "SOURCE.txt"),
  "Copied/converted from local clones of Mascot Studio (https://github.com/Harriszed/mascot-studio)\n" +
    "and claude-desktop-pet (https://github.com/Harriszed/claude-desktop-pet).\n" +
    "Unofficial community projects; Claude's character belongs to Anthropic. Not for redistribution.\n",
);
const missing = Object.keys(FALLBACK).filter((s) => !FALLBACK[s].some(present));
const extra = [...new Set(Object.values(VARIANTS).flat())].filter(present).length;
console.log(`Imported ${copied} GIFs + ${converted} converted SVGs -> ${dest}`);
console.log(`Rotating variations available: ${extra}`);
if (missing.length) console.log(`States without a GIF (keep the regular art): ${missing.join(", ")}`);
console.log("Restart Ulanzi Studio to use them. Optional wide-screen background: node scripts/make-parade.js");
