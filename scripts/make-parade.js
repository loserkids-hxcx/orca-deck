"use strict";

/**
 * Builds a looping "mascot parade" GIF for the D200X wide screen (3_2 background):
 * a dark backdrop with mascots crossing left->right and right->left, one after another.
 *
 *   node scripts/make-parade.js [--out file.gif] [--width 460] [--height 200] [--scale 0.3] [--season auto|<id>]
 *
 * --season auto   dress the parade for today's holiday (region from prefs.json, default automatic)
 * --season <id>   christmas, newyear, valentine, stpatrick, easter, namorados, junina, halloween, thanksgiving
 *
 * Uses the mascot pack imported by scripts/import-mascots.js (not redistributable, so the
 * output stays on your machine; default: <user data>/orca-deck/mascot-parade.gif).
 * Then pick that GIF as the background of "Window view" in Ulanzi Studio.
 * (With "Mascotes sazonais" + "Tela larga sazonal" on, the plugin applies the seasonal parade itself.)
 */

const fs = require("node:fs");
const path = require("node:path");
const { PLUGIN_ROOT } = require("./paths");
const { MascotPack, userDataDir } = require(path.join(PLUGIN_ROOT, "plugin/mascots"));
const { buildParade } = require(path.join(PLUGIN_ROOT, "plugin/parade"));
const { activeSeason, SEASON_BY_ID } = require(path.join(PLUGIN_ROOT, "plugin/seasons"));
const { Prefs } = require(path.join(PLUGIN_ROOT, "plugin/prefs"));

function arg(name, dflt) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
}

const SEASON_ARG = arg("season", "");
const SEASON = SEASON_ARG === "auto" ? activeSeason(new Date(), new Prefs(userDataDir()).get("seasonRegion")) : SEASON_BY_ID[SEASON_ARG] || null;
if (SEASON_ARG && SEASON_ARG !== "auto" && !SEASON) {
  console.error(`Unknown season "${SEASON_ARG}". Use: auto, ${Object.keys(SEASON_BY_ID).join(", ")}`);
  process.exit(2);
}
const OUT = arg("out", path.join(userDataDir(), SEASON ? `mascot-parade-${SEASON.id}.gif` : "mascot-parade.gif"));
const W = Number(arg("width", 460));
const H = Number(arg("height", 200));

const r = buildParade(new MascotPack(), { season: SEASON, width: W, height: H, scale: Number(arg("scale", 0.3)) });
if (!r) {
  console.error("Mascot pack not found. Run: node scripts/import-mascots.js <mascot-studio clone>");
  process.exit(1);
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, r.gif);
console.log(`Parade: ${r.names.join(", ")}${SEASON ? ` · tema: ${SEASON.name}` : ""}`);
console.log(`${W}x${H}, ${r.frames} frames, ${(r.loopMs / 1000).toFixed(1)} s loop, ${(r.gif.length / 1024) | 0} KB -> ${OUT}`);
