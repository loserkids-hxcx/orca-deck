"use strict";

/**
 * Machine-wide Orca Deck preferences (not per key): <user data>/orca-deck/prefs.json
 *
 *   seasonal      false   seasonal mascots (Christmas, New Year, Easter, ...)
 *   seasonRegion  "auto"  "auto" | "br" | "us" | "both" (which regional holidays count)
 *   seasonForce   ""      preview a season regardless of the date (season id)
 *   seasonWide    "off"   wide screen (3_2) on holidays: "off" | "parade" | "overlay"
 *   lang          "auto"  key and panel language: "auto" (follow Ulanzi Studio) | "pt" | "en"
 */

const fs = require("node:fs");
const path = require("node:path");

const DEFAULTS = { seasonal: false, seasonRegion: "auto", seasonForce: "", seasonWide: "off", lang: "auto" };
const ALLOWED = {
  seasonal: (v) => v === true || v === false,
  seasonRegion: (v) => ["auto", "br", "us", "both"].includes(v),
  seasonForce: (v) => typeof v === "string" && /^[a-z]{0,20}$/.test(v),
  seasonWide: (v) => ["off", "parade", "overlay"].includes(v),
  lang: (v) => ["auto", "pt", "en"].includes(v),
};

class Prefs {
  constructor(dataDir) {
    this.file = path.join(dataDir, "prefs.json");
    this.values = { ...DEFAULTS };
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, "utf8"));
      for (const [k, ok] of Object.entries(ALLOWED)) if (k in raw && ok(raw[k])) this.values[k] = raw[k];
    } catch {}
  }

  get(key) {
    return this.values[key];
  }

  /** Apply valid keys only; returns true if something changed (and was saved). */
  set(patch = {}) {
    let changed = false;
    for (const [k, v0] of Object.entries(patch)) {
      const v = k === "seasonal" ? v0 === true || v0 === "true" : v0;
      if (!ALLOWED[k] || !ALLOWED[k](v) || this.values[k] === v) continue;
      this.values[k] = v;
      changed = true;
    }
    if (changed) {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.values, null, 2));
    }
    return changed;
  }
}

module.exports = { Prefs, DEFAULTS };
