"use strict";

/**
 * Agent mascot on the D200X wide screen (key 3_2, "Window view" / background).
 *
 * The Ulanzi plugin protocol cannot draw on 3_2. What works (tested on Studio 3.4.16):
 * the background is a GIF file inside the profile page folder (Images/<uuid>.gif, referenced
 * by the page manifest). Studio re-sends it to the device whenever the profile is loaded
 * (e.g. when you switch back to Orca). So this module swaps that file's contents:
 *   - an agent is working  -> the original background with the mascot of the current activity
 *                             (thinking, running commands, reading, writing, waiting for you…) on top
 *   - it just finished     -> the "done" mascot for a while
 *   - nothing is running   -> the user's original background
 * The original is backed up under <user data>/orca-deck/wide and restored on shutdown.
 * If the user picks a new background in Studio, it becomes the new original.
 *
 * Seasonal backgrounds (Christmas, New Year...) use the same swap. They last for days, so the
 * Studio has plenty of chances to reload the profile: the seasonal file is kept across restarts
 * and the original comes back when the holiday ends or the option is turned off.
 *   mode "parade"  -> the mascot parade dressed for the holiday (plugin/parade.js)
 *   mode "overlay" -> the user's own background with the holiday effect (snow, fireworks...) on top
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { sha1, mascotState } = require("./mascots");
const { composeMascot, decodeFrames, encodeGif } = require("./gif-tools");
const { buildParade } = require("./parade");
const { drawFx } = require("./mascot-deco");

const ORCA_ACTION_PREFIX = "com.loserkids.deck.orca.";
const ACTIVE_PHASES = new Set(["thinking", "executing", "needs"]);
const SHOW_AFTER_MS = 3000; // agent must be busy this long before the background switches
const HIDE_AFTER_MS = 20000; // ... and idle this long before it switches back
const RESCAN_MS = 60000;

function studioDir() {
  if (process.platform === "darwin") return path.join(os.homedir(), "Library", "Application Support", "Ulanzi", "UlanziDeck");
  return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "Ulanzi", "UlanziDeck");
}

function findKey(obj, key, out = []) {
  if (obj && typeof obj === "object") {
    if (Object.prototype.hasOwnProperty.call(obj, key) && obj[key] && typeof obj[key] === "object") out.push(obj);
    for (const v of Object.values(obj)) findKey(v, key, out);
  }
  return out;
}

/**
 * Pages with a GIF background on 3_2 in every profile that uses Orca Deck (any page of the profile
 * has an Orca Deck action), so pages added later are covered too.
 */
function findTargets(root = studioDir()) {
  const targets = [];
  const base = path.join(root, "ProfilesV2");
  let profiles = [];
  try {
    profiles = fs.readdirSync(base).filter((d) => d.endsWith(".ulanziProfile"));
  } catch {
    return targets;
  }
  for (const prof of profiles) {
    let pages = [];
    try {
      pages = fs.readdirSync(path.join(base, prof, "Profiles"));
    } catch {
      continue;
    }
    const found = [];
    let usesOrca = false;
    for (const page of pages) {
      const pageDir = path.join(base, prof, "Profiles", page);
      let manifest;
      try {
        manifest = JSON.parse(fs.readFileSync(path.join(pageDir, "manifest.json"), "utf8"));
      } catch {
        continue;
      }
      for (const holder of findKey(manifest, "3_2")) {
        const slot = holder["3_2"];
        if (Object.values(holder).some((a) => a && typeof a.Action === "string" && a.Action.startsWith(ORCA_ACTION_PREFIX))) usesOrca = true;
        const rel = slot?.ViewParam?.[0]?.IconRel || "";
        if (slot.Action !== "com.ulanzi.ulanzideck.smallwindow.window" || !/\.gif$/i.test(rel)) continue;
        const file = path.join(pageDir, rel);
        if (path.relative(pageDir, file).startsWith("..")) continue;
        found.push({ id: `${prof}/${page}`, file });
      }
      if (!usesOrca && JSON.stringify(manifest).includes(ORCA_ACTION_PREFIX)) usesOrca = true;
    }
    if (usesOrca) targets.push(...found);
  }
  return targets;
}

function writeAtomic(file, buf) {
  const tmp = `${file}.orca-deck.tmp`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, file);
}

class WideScreen {
  constructor({ mascots, dataDir, logger = () => {}, root = studioDir(), now = () => Date.now(), seasonal = () => null } = {}) {
    this.mascots = mascots;
    this.seasonal = seasonal; // () => { season, mode } | null
    this.logger = logger;
    this.root = root;
    this.now = now;
    this.dir = path.join(dataDir, "wide");
    this.statePath = path.join(this.dir, "state.json");
    this.state = this._load();
    this.targets = [];
    this._scannedAt = -Infinity;
    this._candidate = { agent: "", since: 0 };
    this.showing = "";
    this._timer = null;
  }

  /** Activity mascot: opt-in (off by default); the user may prefer a fixed background such as the mascot parade. */
  get activity() {
    return this.state.optIn === true;
  }

  /** Anything to manage: the activity mascot or a seasonal background. */
  get enabled() {
    return this.activity || Boolean(this._seasonKey());
  }

  _seasonKey() {
    const s = this.seasonal();
    return s && s.season && (s.mode === "parade" || s.mode === "overlay") ? `season:${s.season.id}:${s.mode}` : "";
  }

  setEnabled(on) {
    if (Boolean(on) === this.activity) return;
    this.state.optIn = Boolean(on);
    this._save();
    this.tick();
  }

  _load() {
    try {
      const s = JSON.parse(fs.readFileSync(this.statePath, "utf8"));
      return { optIn: s.optIn === true, files: s.files || {} };
    } catch {
      return { optIn: false, files: {} };
    }
  }

  _save() {
    fs.mkdirSync(this.dir, { recursive: true });
    writeAtomic(this.statePath, Buffer.from(JSON.stringify(this.state, null, 1)));
  }

  /** Returns true when a (re)scan happened; files are then re-verified against the saved state. */
  _rescan(force = false) {
    if (!force && this.now() - this._scannedAt < RESCAN_MS) return false;
    this._scannedAt = this.now();
    this.targets = findTargets(this.root);
    return true;
  }

  /** Called with every agents summary. */
  update(summary) {
    const a = summary?.online ? summary.primary : null;
    const state = a && ACTIVE_PHASES.has(a.phase) ? mascotState(a.phase, a.tool) : "";
    const agent = state && this.mascots.file(state) ? state : "";
    // switching between two activities is immediate once a mascot is on screen
    if (agent !== this._candidate.agent) this._candidate = { agent, since: agent && this._candidate.agent ? this._candidate.since : this.now() };
    this.tick();
  }

  /** Decide what the background should be, honoring the show/hide delays. */
  desired() {
    const season = this._seasonKey();
    if (!this.activity) return season;
    const c = this._candidate;
    const age = this.now() - c.since;
    const mascotOn = this.showing && !this.showing.startsWith("season:");
    if (c.agent && (age >= SHOW_AFTER_MS || mascotOn)) return c.agent;
    if (!c.agent && mascotOn && age < HIDE_AFTER_MS) return this.mascots.file("done") ? "done" : this.showing;
    return season;
  }

  tick() {
    clearTimeout(this._timer);
    if (!this.enabled) {
      // nothing on: make sure no mascot / seasonal background is left from an earlier run
      if (Object.values(this.state.files).some((r) => r.showing)) this.restoreAll();
      return;
    }
    try {
      const verify = this._rescan();
      this._apply(this.desired(), verify);
    } catch (err) {
      this.logger("warn", `Wide screen: ${err.message}`);
    }
    // re-evaluate once the pending delay elapses
    this._timer = setTimeout(() => this.tick(), 2000);
    this._timer.unref?.();
  }

  _apply(agent, verify = true) {
    let dirty = false;
    for (const t of this.targets) {
      const known = this.state.files[t.file];
      if (!verify && known && known.showing === agent) continue;
      let cur;
      try {
        cur = fs.readFileSync(t.file);
      } catch {
        continue;
      }
      const curHash = sha1(cur);
      let rec = this.state.files[t.file];
      if (!rec || (curHash !== rec.writtenHash && curHash !== rec.originalHash)) {
        // first sight, or the user chose a new background in Studio -> that is the new original
        fs.mkdirSync(path.join(this.dir, "originals"), { recursive: true });
        const backup = path.join(this.dir, "originals", `${curHash}.gif`);
        if (!fs.existsSync(backup)) fs.writeFileSync(backup, cur);
        rec = { backup, originalHash: curHash, writtenHash: curHash, showing: "" };
        this.state.files[t.file] = rec;
        dirty = true;
        this.logger("info", `Wide screen: background original saved for ${t.id}`);
      }
      if (rec.showing === agent) continue;
      let buf;
      if (agent.startsWith("season:")) {
        buf = this.seasonalBackground(agent, rec);
        if (!buf) continue;
      } else if (agent) {
        buf = this.composed(agent, rec);
        if (!buf) continue;
      } else {
        buf = fs.readFileSync(rec.backup);
      }
      writeAtomic(t.file, buf);
      rec.writtenHash = sha1(buf);
      rec.showing = agent;
      dirty = true;
      this.logger("info", `Wide screen: ${t.id} -> ${agent || "original"}`);
    }
    this.showing = agent;
    if (dirty) this._save();
  }

  /** Original background + mascot for a state, cached on disk per (background, mascot file). */
  composed(state, rec) {
    const file = this.mascots.file(state);
    if (!file) return null;
    const cacheDir = path.join(this.dir, "composed");
    const out = path.join(cacheDir, `v3-${rec.originalHash.slice(0, 12)}-${path.basename(file, ".gif")}-${this.mascots.stamp(file)}.gif`);
    try {
      return fs.readFileSync(out);
    } catch {}
    const bg = fs.readFileSync(rec.backup);
    const W = bg.readUInt16LE(6);
    const H = bg.readUInt16LE(8);
    const h = Math.round(H * 0.68);
    const w = Math.round(W * 0.32);
    const t0 = Date.now();
    const buf = composeMascot(bg, fs.readFileSync(file), { x: W - w - Math.round(W * 0.02), y: H - h, w, h }, { crop: this.mascots.cropBox() });
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(out, buf);
    this.logger("info", `Wide screen: composed ${state} (${Date.now() - t0} ms)`);
    return buf;
  }

  /**
   * Seasonal background, cached on disk. "parade": the holiday parade (same for every page);
   * "overlay": this page's original background with the holiday effect drawn over it.
   */
  seasonalBackground(key, rec) {
    const [, id, mode] = key.split(":");
    const s = this.seasonal();
    if (!s || s.season.id !== id) return null;
    const cacheDir = path.join(this.dir, "composed");
    const out = path.join(cacheDir, mode === "parade" ? `season-v1-${id}-parade.gif` : `season-v1-${id}-overlay-${rec.originalHash.slice(0, 12)}.gif`);
    try {
      return fs.readFileSync(out);
    } catch {}
    const t0 = Date.now();
    let buf = null;
    if (mode === "parade") {
      buf = buildParade(this.mascots, { season: s.season })?.gif || null;
    } else {
      const d = decodeFrames(fs.readFileSync(rec.backup), { maxFrames: 200 });
      const frames = d.frames.map((f, i) => {
        const rgba = Uint8Array.from(f.rgba);
        drawFx(s.season.deco.fx, rgba, d.width, d.height, i / d.frames.length, 9);
        return { rgba, delayCs: f.delayCs };
      });
      buf = encodeGif(frames, d.width, d.height);
    }
    if (!buf) return null;
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(out, buf);
    this.logger("info", `Wide screen: seasonal ${id} (${mode}) built in ${Date.now() - t0} ms`);
    return buf;
  }

  /**
   * Put every original background back (shutdown / feature disabled). Synchronous on purpose.
   * keepSeasonal (shutdown): a seasonal background stays, so it is still there next time the
   * Studio loads the profile; an activity mascot is replaced by the seasonal background.
   */
  restoreAll({ keepSeasonal = false } = {}) {
    clearTimeout(this._timer);
    const season = keepSeasonal ? this._seasonKey() : "";
    let dirty = false;
    for (const [file, rec] of Object.entries(this.state.files)) {
      if (!rec.showing || (season && rec.showing === season)) continue;
      try {
        const cur = fs.readFileSync(file);
        const buf = season ? this.seasonalBackground(season, rec) : null;
        if (sha1(cur) === rec.writtenHash) writeAtomic(file, buf || fs.readFileSync(rec.backup));
        rec.showing = buf ? season : "";
        rec.writtenHash = buf ? sha1(buf) : rec.originalHash;
        dirty = true;
      } catch (err) {
        if (err.code === "ENOENT") {
          delete this.state.files[file];
          dirty = true;
        } else this.logger("warn", `Wide screen restore failed: ${err.message}`);
      }
    }
    this.showing = "";
    this._candidate = { agent: "", since: this.now() };
    if (dirty) this._save();
  }

  status() {
    return { enabled: this.activity, seasonal: this._seasonKey(), targets: this.targets.length, showing: this.showing, mascots: this.mascots.installed };
  }
}

module.exports = { WideScreen, findTargets, studioDir };
