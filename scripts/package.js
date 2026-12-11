"use strict";

/**
 * Release packaging (safe to upload to GitHub Releases):
 *   dist/release/com.ulanzi.orcadeck.ulanziPlugin.zip   plugin, plugin folder at the zip root: extract straight into Studio's Plugins/
 *   dist/release/Orca*.ulanziDeckProfile                generic presets for Windows and macOS, in Studio's export format
 * Runtime files (bridge-port.js with its session token, debug.log) are never included.
 */

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { PLUGIN_ROOT, PLUGIN_DIR_NAME, DIST } = require("./paths");
const { buildZip, collectEntries } = require("./lib/zip");

const EXCLUDE = new Set(["bridge-port.js", "debug.log", ".DS_Store", "Thumbs.db"]);

function run(script, args = []) {
  execFileSync(process.execPath, [path.join(__dirname, script), ...args], { stdio: "inherit" });
}

run("validate.js");
run("build-profiles.js", ["--generic"]);

const out = path.join(DIST, "release");
fs.mkdirSync(out, { recursive: true });
const entries = collectEntries(PLUGIN_ROOT, PLUGIN_DIR_NAME, { exclude: (rel, ent) => EXCLUDE.has(ent.name) || rel.endsWith(".log") });
const zip = buildZip(entries);
const zipPath = path.join(out, `${PLUGIN_DIR_NAME}.zip`);
fs.writeFileSync(zipPath, zip);
console.log(`Packaged plugin -> ${path.relative(process.cwd(), zipPath)} (${entries.length} entries)`);
