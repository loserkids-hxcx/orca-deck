"use strict";

/**
 * Mascot pack: one animated GIF per agent activity (Claude-style pixel mascot from
 * Mascot Studio, https://github.com/Harriszed/mascot-studio — unofficial, no redistribution
 * license, so the GIFs are NEVER bundled: scripts/import-mascots.js copies them from the
 * user's own clone into the user data folder).
 *
 *   <user data>/orca-deck/mascot/<state>-fluid.gif  (preferred, smoother)
 *   <user data>/orca-deck/mascot/<state>.gif
 *
 * Windows: %APPDATA%\orca-deck   macOS: ~/Library/Application Support/orca-deck
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { decodeFrames, gifDurationMs, opaqueBox, trimFrames, resizeContain, encodePng } = require("./gif-tools");
const { decorate, decoKey } = require("./mascot-deco");

function userDataDir() {
  if (process.platform === "darwin") return path.join(os.homedir(), "Library", "Application Support", "orca-deck");
  if (process.platform === "win32") return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "orca-deck");
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "orca-deck");
}

function sha1(buf) {
  return crypto.createHash("sha1").update(buf).digest("hex");
}

/** Fallback chain per state: the first file that exists wins. */
const FALLBACK = {
  thinking: ["thinking"],
  "running-commands": ["running-commands", "using-tool"],
  reading: ["reading", "using-tool"],
  writing: ["writing", "typing", "using-tool"],
  "searching-code": ["searching-code", "reading", "using-tool"],
  "searching-web": ["searching-web", "searching-code", "using-tool"],
  "directing-helpers": ["directing-helpers", "using-tool"],
  "plan-progress": ["plan-progress", "writing", "using-tool"],
  testing: ["testing", "running-commands", "using-tool"],
  committing: ["committing", "running-commands", "using-tool"],
  "using-tool": ["using-tool"],
  "waiting-for-you": ["waiting-for-you", "greeting"],
  done: ["done", "greeting", "idle"],
  idle: ["idle"],
  asleep: ["asleep", "idle"],
  walking: ["walking", "idle"],
  greeting: ["greeting", "waiting-for-you"],
};

/**
 * Variations rotated per state (the first one that exists is shown first when the state
 * starts; the others take turns every few seconds). Missing files are simply skipped.
 * idle-breathe / idle-look-around come from claude-desktop-pet SVGs (converted on import).
 */
const VARIANTS = {
  idle: ["idle", "idle-breathe", "idle-look-around", "gag-dance", "gag-coffee", "gag-robot", "idle-wizard-hat"],
  thinking: ["thinking", "thinking-wizard-hat", "gag-buffering", "gag-tokens", "gag-hallucinate", "gag-context"],
  "running-commands": ["running-commands", "running-commands-sunglasses", "gag-deploy", "server-running"],
  writing: ["writing", "writing-sunglasses", "typing", "gag-prompt"],
  reading: ["reading", "reading-wizard-hat"],
  done: ["done", "greeting-crown", "gag-dance"],
  asleep: ["asleep", "asleep-nightcap", "gag-nap"],
  // Needs You key with nothing pending
  standby: ["waiting-for-you", "walking", "idle-look-around", "idle-breathe"],
};

/** Minimum time a variation stays on screen (longer GIFs play one full loop). */
const ROTATE_MS = 12000;

/** Mascots used by scripts/make-parade.js (wide-screen background), in order of appearance. */
const PARADE = ["walking", "greeting-crown", "running-commands-sunglasses", "thinking-wizard-hat", "error-propeller-cap"];

const TOOL_RULES = [
  [/^(bash|shell|powershell|terminal|run|exec|command|killshell|bashoutput)/i, "running-commands"],
  [/(read|view|cat|open|notebookread|ls$|list)/i, "reading"],
  [/(write|edit|multiedit|patch|apply|create|replace|insert|notebookedit|str_replace)/i, "writing"],
  [/(grep|glob|search|find|ripgrep|codebase)/i, "searching-code"],
  [/(web|fetch|browse|http|url)/i, "searching-web"],
  [/^(task|agent|subagent|spawn|delegate)/i, "directing-helpers"],
  [/(todo|plan)/i, "plan-progress"],
  [/(test|jest|vitest|pytest)/i, "testing"],
  [/(commit|git)/i, "committing"],
];

/** Orca agent phase (+ raw tool name) -> mascot state. */
function mascotState(phase, toolName = "") {
  if (phase === "thinking") return "thinking";
  if (phase === "needs") return "waiting-for-you";
  if (phase === "done") return "done";
  if (phase === "offline") return "asleep";
  if (phase === "executing") {
    const t = String(toolName || "").replace(/^mcp__[^_]+__/, "");
    for (const [re, state] of TOOL_RULES) if (re.test(t)) return state;
    return "using-tool";
  }
  return "idle";
}

class MascotPack {
  constructor({ dataDir = userDataDir(), extraDirs = [], logger = () => {} } = {}) {
    this.dataDir = dataDir;
    this.dirs = [path.join(dataDir, "mascot"), ...extraDirs];
    this.cacheDir = path.join(dataDir, "cache");
    this.logger = logger;
    this._frames = new Map(); // decoded RGBA (big): only a few
    this._keys = new Map(); // key-sized PNG frames (small): every variation
  }

  /** Path of the GIF for a mascot state (following the fallback chain), or null. */
  file(state) {
    for (const name of FALLBACK[state] || [state]) {
      for (const dir of this.dirs) {
        for (const f of [`${name}-fluid.gif`, `${name}.gif`]) {
          const p = path.join(dir, f);
          try {
            if (fs.statSync(p).isFile()) return p;
          } catch {}
        }
      }
    }
    return null;
  }

  /** True if this exact mascot (no fallback) exists. */
  has(name) {
    return this.dirs.some((dir) => [`${name}-fluid.gif`, `${name}.gif`].some((f) => {
      try {
        return fs.statSync(path.join(dir, f)).isFile();
      } catch {
        return false;
      }
    }));
  }

  /** Variations available for a state (at least the state itself, resolved by fallback). */
  variants(state) {
    const list = (VARIANTS[state] || [state]).filter((n) => this.has(n));
    if (list.length) return list;
    return [state === "standby" ? "waiting-for-you" : state];
  }

  /** Loop length (ms) of a mascot as shown on the key. */
  loopMs(name) {
    const p = this.file(name);
    if (!p) return 0;
    const key = p + this.stamp(p);
    this._loops ||= new Map();
    if (!this._loops.has(key)) {
      this._loops.set(key, gifDurationMs(fs.readFileSync(p)));
    }
    return this._loops.get(key);
  }

  get installed() {
    return Boolean(this.file("thinking") || this.file("idle"));
  }

  stamp(p) {
    const st = fs.statSync(p);
    return `${Math.round(st.mtimeMs)}-${st.size}`;
  }

  /** One crop for the whole pack so the mascot keeps the same scale in every state. */
  cropBox() {
    const files = [...new Set(Object.keys(FALLBACK).map((s) => this.file(s)).filter(Boolean))];
    const sig = files.map((p) => p + this.stamp(p)).join("|");
    if (this._crop && this._crop.sig === sig) return this._crop.box;
    // median of each edge across states (+margin): props that fly far out in one state
    // (arrows, "Zzz") are clipped instead of shrinking the mascot everywhere
    const boxes = files.map((p) => opaqueBox(decodeFrames(fs.readFileSync(p), { maxFrames: 16 }))).filter(Boolean);
    let box = null;
    if (boxes.length) {
      const med = (k) => {
        const v = boxes.map((b) => b[k]).sort((x, y) => x - y);
        return v[Math.floor(v.length / 2)];
      };
      const m = 14;
      box = { x0: med("x0") - m, y0: med("y0") - m, x1: med("x1") + m, y1: med("y1") + m };
    }
    this._crop = { sig, box };
    return box;
  }

  /** Decoded RGBA frames of a state's GIF (cached; at most maxFrames). */
  decoded(state, maxFrames = 48) {
    const p = this.file(state);
    if (!p) return null;
    const key = `${p}|${this.stamp(p)}|${maxFrames}`;
    if (!this._frames.has(key)) {
      this._frames.set(key, trimFrames(decodeFrames(fs.readFileSync(p), { maxFrames }), this.cropBox()));
      while (this._frames.size > 3) this._frames.delete(this._frames.keys().next().value);
    }
    return this._frames.get(key);
  }

  /**
   * PNG frames (data URIs, transparent) fitted into W x H, for the Status key.
   * Long GIFs are thinned to maxFrames (dropped frames give their time to the previous one),
   * so the whole animation still plays at its real speed.
   * deco: props/effects drawn over the mascot (plugin/mascot-deco.js), e.g. seasonal hats.
   */
  keyFrames(state, W = 176, H = 136, maxFrames = 36, deco = null) {
    const p = this.file(state);
    if (!p) return null;
    const key = `key|${p}|${this.stamp(p)}|${W}x${H}|${maxFrames}|${decoKey(deco)}`;
    if (this._keys.has(key)) return this._keys.get(key);
    let d = this.decoded(state, 120);
    if (deco) d = decorate({ ...d, frames: thinFrames(d.frames, maxFrames) }, deco, { maxFrames });
    const list = thinFrames(d.frames, maxFrames).map((f) => ({
      png: "data:image/png;base64," + encodePng(resizeContain(f.rgba, d.width, d.height, W, H), W, H).toString("base64"),
      delayCs: f.delayCs,
    }));
    this._keys.set(key, list);
    while (this._keys.size > 64) this._keys.delete(this._keys.keys().next().value);
    return list;
  }
}

/** Keep at most max frames, evenly spaced, preserving the total duration. */
function thinFrames(frames, max) {
  if (frames.length <= max) return frames;
  const out = [];
  for (let i = 0; i < frames.length; i++) {
    const slot = Math.floor((i * max) / frames.length);
    if (out.length <= slot) out.push({ ...frames[i], delayCs: frames[i].delayCs || 10 });
    else out[out.length - 1].delayCs += frames[i].delayCs || 10;
  }
  return out;
}

/**
 * Per-key rotation: which variation of a state to show now, and until when.
 * A new state always starts with its main animation.
 */
class VariantRotator {
  constructor({ holdMs = ROTATE_MS } = {}) {
    this.holdMs = holdMs;
    this.state = null;
    this.name = null;
    this.until = 0;
  }

  pick(pack, state, { now = Date.now(), rotate = true } = {}) {
    const list = rotate ? pack.variants(state) : pack.variants(state).slice(0, 1);
    const hold = (n) => Math.max(this.holdMs, pack.loopMs(n) || 0);
    if (state !== this.state || !list.includes(this.name)) {
      this.state = state;
      this.name = list[0];
      this.until = now + hold(this.name);
    } else if (now >= this.until && list.length > 1) {
      this.name = list[(list.indexOf(this.name) + 1) % list.length];
      this.until = now + hold(this.name);
    }
    return { name: this.name, until: list.length > 1 ? this.until : Infinity };
  }
}

module.exports = { MascotPack, VariantRotator, mascotState, userDataDir, sha1, thinFrames, FALLBACK, VARIANTS, PARADE, ROTATE_MS };
