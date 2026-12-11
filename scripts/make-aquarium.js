"use strict";

/**
 * Wide-screen background from the orca.dev "aquarium" screensaver (the pixel-art fish tank the
 * site shows when idle; open https://orca.dev/?screensaver to see it).
 *
 *   node scripts/make-aquarium.js [--seconds 24] [--scale 1|2] [--fps 10] [--out file.gif] [--file chunk.js]
 *
 * The aquarium code belongs to the Orca website and has no published license, so it is NOT copied
 * into this repo: the script downloads the site's own screensaver chunk at run time (or reads
 * --file), runs it inside a sandbox (node:vm) that only exposes a fake <canvas> drawn in software,
 * and records the frames. The resulting GIF stays on your machine
 * (default: <user data>/orca-deck/orca-aquarium.gif). Pick it as the "Window view" background.
 */

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { PLUGIN_ROOT } = require("./paths");
const { userDataDir } = require(path.join(PLUGIN_ROOT, "plugin/mascots"));
const { encodeGif } = require(path.join(PLUGIN_ROOT, "plugin/gif-tools"));

function arg(name, dflt) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
}

const OUT_W = 460;
const OUT_H = 200;
const SCALE = Number(arg("scale", 1)) === 2 ? 2 : 1;
const SECONDS = Math.max(4, Math.min(60, Number(arg("seconds", 24))));
const FPS = Math.max(4, Math.min(20, Number(arg("fps", 10))));
const OUT = arg("out", path.join(userDataDir(), `orca-aquarium${SCALE === 2 ? "-2x" : ""}.gif`));
const SITE = "https://orca.dev";

// ------------------------------------------------------------------ tiny software canvas 2D

function parseColor(s) {
  s = String(s).trim();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.replace(/./g, "$&$&");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(s);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
  return [0, 0, 0, 0];
}

class Gradient {
  constructor(kind, args) {
    this.kind = kind;
    this.args = args;
    this.stops = [];
  }
  addColorStop(at, color) {
    this.stops.push({ at: Number(at), c: parseColor(color) });
    this.stops.sort((a, b) => a.at - b.at);
  }
  at(x, y) {
    let t;
    if (this.kind === "linear") {
      const [x0, y0, x1, y1] = this.args;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = dx * dx + dy * dy || 1;
      t = ((x - x0) * dx + (y - y0) * dy) / len;
    } else {
      const [, , r0, x1, y1, r1] = this.args;
      t = (Math.hypot(x - x1, y - y1) - r0) / (r1 - r0 || 1);
    }
    const s = this.stops;
    if (!s.length) return [0, 0, 0, 0];
    if (t <= s[0].at) return s[0].c;
    if (t >= s[s.length - 1].at) return s[s.length - 1].c;
    for (let i = 1; i < s.length; i++) {
      if (t <= s[i].at) {
        const a = s[i - 1];
        const b = s[i];
        const k = (t - a.at) / (b.at - a.at || 1);
        return a.c.map((v, j) => v + (b.c[j] - v) * k);
      }
    }
    return s[s.length - 1].c;
  }
}

class Canvas {
  constructor(w = 300, h = 150) {
    this._ctx = null;
    this.resize(w, h);
  }
  resize(w, h) {
    this._w = Math.max(1, Math.floor(w));
    this._h = Math.max(1, Math.floor(h));
    this.data = new Float32Array(this._w * this._h * 4); // straight RGBA, 0..1
  }
  get width() {
    return this._w;
  }
  set width(v) {
    this.resize(v, this._h);
  }
  get height() {
    return this._h;
  }
  set height(v) {
    this.resize(this._w, v);
  }
  getContext(kind) {
    if (kind !== "2d") return null;
    this._ctx ||= new Context2D(this);
    return this._ctx;
  }
}

class Context2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.fillStyle = "#000";
    this.globalAlpha = 1;
    this.imageSmoothingEnabled = false;
    this._stack = [];
    this._path = [];
  }
  save() {
    this._stack.push({ fillStyle: this.fillStyle, globalAlpha: this.globalAlpha });
  }
  restore() {
    Object.assign(this, this._stack.pop() || {});
  }
  createLinearGradient(...a) {
    return new Gradient("linear", a);
  }
  createRadialGradient(...a) {
    return new Gradient("radial", a);
  }
  _blend(x, y, c) {
    const W = this.canvas._w;
    const d = this.canvas.data;
    const a = (c[3] ?? 1) * this.globalAlpha;
    if (a <= 0) return;
    const o = (y * W + x) * 4;
    const da = d[o + 3];
    const oa = a + da * (1 - a);
    for (let k = 0; k < 3; k++) d[o + k] = oa > 0 ? ((c[k] / 255) * a + d[o + k] * da * (1 - a)) / oa : 0;
    d[o + 3] = oa;
  }
  _style() {
    return typeof this.fillStyle === "string" ? parseColor(this.fillStyle) : this.fillStyle;
  }
  clearRect(x, y, w, h) {
    const { _w: W, _h: H, data } = this.canvas;
    for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(H, Math.ceil(y + h)); yy++) {
      for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(W, Math.ceil(x + w)); xx++) data.fill(0, (yy * W + xx) * 4, (yy * W + xx) * 4 + 4);
    }
  }
  fillRect(x, y, w, h) {
    const { _w: W, _h: H } = this.canvas;
    const st = this._style();
    const grad = st instanceof Gradient;
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(W, Math.round(x + w));
    const y1 = Math.min(H, Math.round(y + h));
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) this._blend(xx, yy, grad ? st.at(xx + 0.5, yy + 0.5) : st);
  }
  beginPath() {
    this._path = [];
  }
  moveTo(x, y) {
    this._path.push([x, y]);
  }
  lineTo(x, y) {
    this._path.push([x, y]);
  }
  closePath() {}
  fill() {
    // even-odd scanline fill of the current polygon
    const p = this._path;
    if (p.length < 3) return;
    const { _w: W, _h: H } = this.canvas;
    const st = this._style();
    const grad = st instanceof Gradient;
    const ys = p.map((q) => q[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(H, Math.ceil(Math.max(...ys))); y++) {
      const cy = y + 0.5;
      const xs = [];
      for (let i = 0; i < p.length; i++) {
        const [ax, ay] = p[i];
        const [bx, by] = p[(i + 1) % p.length];
        if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.max(0, Math.round(xs[k])); x < Math.min(W, Math.round(xs[k + 1])); x++) this._blend(x, y, grad ? st.at(x + 0.5, cy) : st);
      }
    }
  }
  drawImage(img, x, y, w, h) {
    const sw = img._w;
    const sh = img._h;
    const dw = Math.round(w ?? sw);
    const dh = Math.round(h ?? sh);
    const { _w: W, _h: H } = this.canvas;
    const src = img.data;
    for (let yy = 0; yy < dh; yy++) {
      const ty = Math.round(y) + yy;
      if (ty < 0 || ty >= H) continue;
      const sy = Math.min(sh - 1, Math.floor((yy * sh) / dh));
      for (let xx = 0; xx < dw; xx++) {
        const tx = Math.round(x) + xx;
        if (tx < 0 || tx >= W) continue;
        const sx = Math.min(sw - 1, Math.floor((xx * sw) / dw));
        const o = (sy * sw + sx) * 4;
        if (src[o + 3] <= 0) continue;
        this._blend(tx, ty, [src[o] * 255, src[o + 1] * 255, src[o + 2] * 255, src[o + 3]]);
      }
    }
  }
}

// ------------------------------------------------------------------ fetch the screensaver chunk

async function getText(url) {
  const res = await fetch(url, { headers: { "user-agent": "orca-deck-aquarium/1.0" } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

async function loadChunk() {
  const file = arg("file", "");
  if (file) return fs.readFileSync(file, "utf8");
  const html = await getText(`${SITE}/`);
  const scripts = [...html.matchAll(/src="(\/_next\/static\/chunks\/[\w.~-]+\.js)"/g)].map((m) => m[1]);
  for (const s of scripts) {
    const js = await getText(SITE + s);
    const i = js.indexOf("orca:open-screensaver");
    if (i < 0) continue;
    // the lazy loader right before it: Promise.all(["static/chunks/<id>.js"]...)
    const before = js.slice(Math.max(0, i - 1500), i);
    const all = [...before.matchAll(/"(static\/chunks\/[\w.~-]+\.js)"/g)];
    if (!all.length) continue;
    const chunkPath = all[all.length - 1][1];
    console.log(`Screensaver chunk: ${SITE}/_next/${chunkPath}`);
    return getText(`${SITE}/_next/${chunkPath}`);
  }
  throw new Error("Screensaver code not found on orca.dev (the site may have changed). Use --file <chunk.js>.");
}

// ------------------------------------------------------------------ run it in a sandbox

function runAquarium(code, sceneW, sceneH) {
  const modules = new Map();
  let rafCb = null;
  let now = 0;
  const scale = 4; // the site uses 4 screen px per scene px on wide windows
  const sandbox = {
    console: { log() {}, warn() {}, error() {} },
    Math,
    Array,
    Object,
    Number,
    String,
    Map,
    Set,
    Promise,
    JSON,
    navigator: { userAgent: "Mozilla/5.0 (Windows NT 10.0)" },
    performance: { now: () => now },
    requestAnimationFrame: (cb) => {
      rafCb = cb;
      return 1;
    },
    cancelAnimationFrame: () => {},
    document: { createElement: (tag) => (tag === "canvas" ? new Canvas() : {}), hidden: false, addEventListener() {}, removeEventListener() {}, currentScript: undefined },
    window: { innerWidth: sceneW * scale, innerHeight: sceneH * scale, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) },
  };
  sandbox.globalThis = sandbox;
  sandbox.TURBOPACK = { push: (arr) => { for (let k = 1; k + 1 < arr.length; k += 2) modules.set(arr[k], arr[k + 1]); } };
  vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
  vm.runInContext(code, sandbox, { timeout: 5000 });

  // minimal React stand-in: run the component once, then its effects
  const refs = [];
  const effects = [];
  const React = {
    useRef: (v) => {
      const r = { current: v };
      refs.push(r);
      return r;
    },
    useState: (v) => [v, () => {}],
    useEffect: (fn) => effects.push(fn),
    useCallback: (fn) => fn,
  };
  // every import resolves to one object holding both the hooks and the JSX runtime
  const runtime = { ...React, jsx: () => null, jsxs: () => null, Fragment: null };
  let Component = null;
  for (const factory of modules.values()) {
    const e = {
      i: () => runtime,
      s: (arr) => {
        const k = arr.indexOf("default");
        if (k >= 0 && typeof arr[k + 2] === "function") Component = arr[k + 2];
      },
      n: () => {},
      v: () => {},
      A: () => Promise.resolve({}),
      l: () => Promise.resolve(),
    };
    try {
      factory(e);
    } catch {}
    if (Component) break;
  }
  if (!Component) throw new Error("Screensaver component not found in the chunk.");
  Component({ visible: true, onDismiss() {} });
  const canvas = new Canvas();
  refs[0].current = canvas;
  for (const fn of effects) fn();
  if (!rafCb) throw new Error("Screensaver did not start its animation loop.");
  return {
    canvas,
    step(ms) {
      now += ms;
      const cb = rafCb;
      rafCb = null;
      cb(now);
    },
  };
}

// ------------------------------------------------------------------ record

async function main() {
  const code = await loadChunk();
  const sceneW = Math.ceil(OUT_W / SCALE);
  const sceneH = Math.max(140, Math.ceil(OUT_H / SCALE));
  const aq = runAquarium(code, sceneW, sceneH);
  const stepMs = 1000 / FPS;
  // warm up so fish are spread out and the orca is already on screen
  aq.step(0);
  for (let t = 0; t < 4000; t += 40) aq.step(40);
  const BG = [3, 8, 15];
  const rec = [];
  const n = Math.round(SECONDS * FPS);
  const fade = Math.round(FPS * 1.5); // cross-fade the loop seam
  const cropY = Math.max(0, Math.round((sceneH * SCALE - OUT_H) * 0.7)); // 2x: favour the sea floor (castle, chest, crab)
  for (let i = 0; i < n + fade; i++) {
    for (let k = 0; k < 4; k++) aq.step(stepMs / 4);
    const c = aq.canvas;
    const rgba = new Uint8Array(OUT_W * OUT_H * 4);
    for (let y = 0; y < OUT_H; y++) {
      const sy = Math.min(c.height - 1, Math.floor((y + cropY) / SCALE));
      const scan = y % 3 === 0 ? 0.86 : 1; // the site's CRT scanlines
      const vy = (y - OUT_H / 2) / (OUT_H / 2);
      for (let x = 0; x < OUT_W; x++) {
        const sx = Math.min(c.width - 1, Math.floor(x / SCALE));
        const o = (sy * c.width + sx) * 4;
        const a = c.data[o + 3];
        const vx = (x - OUT_W / 2) / (OUT_W / 2);
        const vig = 1 - 0.42 * Math.max(0, Math.hypot(vx, vy) / Math.SQRT2 - 0.58) / 0.42; // radial vignette
        const p = (y * OUT_W + x) * 4;
        for (let k = 0; k < 3; k++) rgba[p + k] = Math.round((c.data[o + k] * 255 * a + BG[k] * (1 - a)) * scan * vig);
        rgba[p + 3] = 255;
      }
    }
    rec.push(rgba);
  }
  // out[j] = rec[j + fade]; the last frames blend into rec[0..fade) so out[n-1] -> out[0] is seamless
  const frames = [];
  for (let j = 0; j < n; j++) {
    let rgba = rec[j + fade];
    const k = j - (n - fade);
    if (k >= 0) {
      const w = (k + 1) / (fade + 1);
      const a = rgba;
      const b = rec[k];
      rgba = new Uint8Array(a.length);
      for (let p = 0; p < a.length; p++) rgba[p] = Math.round(a[p] * (1 - w) + b[p] * w);
    }
    frames.push({ rgba, delayCs: Math.round(100 / FPS) });
  }
  const gif = encodeGif(frames, OUT_W, OUT_H);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, gif);
  console.log(`Aquarium: ${OUT_W}x${OUT_H} (scene ${sceneW}x${sceneH}, ${SCALE}x), ${n} frames, ${SECONDS}s, ${(gif.length / 1024) | 0} KB -> ${OUT}`);
  console.log('In Ulanzi Studio, choose this GIF as the background of "Window view" (3_2).');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
