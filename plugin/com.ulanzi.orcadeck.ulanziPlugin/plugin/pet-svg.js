"use strict";

/**
 * Converts the frame-based pixel SVGs of claude-desktop-pet
 * (https://github.com/Harriszed/claude-desktop-pet, assets/*.svg) into RGBA frames / GIF.
 *
 * Those SVGs are only <rect>s grouped in <g class="cm-frame cm-frame-N">, and the animation
 * is CSS: each frame group toggles its opacity with `steps(1, end)` keyframes. We read the
 * keyframes, build the timeline and rasterize the rects ourselves (no SVG renderer needed).
 * Used by scripts/import-mascots.js only; the artwork is never bundled.
 */

const { encodeGif } = require("./gif-tools");

function attr(s, name) {
  const m = new RegExp(`\\b${name}="([^"]*)"`).exec(s);
  return m ? m[1] : null;
}

/** "var(--cm-color, #DD775B)" -> [221,119,91]; "#FFF" / "#FFFDF5" -> rgb. */
function parseColor(fill) {
  if (!fill) return null;
  const v = /var\(\s*--[\w-]+\s*,\s*([^)]+)\)/.exec(fill);
  let c = (v ? v[1] : fill).trim();
  if (!c.startsWith("#")) return null;
  c = c.slice(1);
  if (c.length === 3) c = c.replace(/./g, "$&$&");
  if (c.length !== 6) return null;
  return [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16));
}

function parsePetSvg(text) {
  const vb = (attr(text, "viewBox") || "0 0 240 220").trim().split(/[\s,]+/).map(Number);
  const frames = new Map();
  for (const g of text.matchAll(/<g class="cm-frame cm-frame-(\d+)"[^>]*>([\s\S]*?)<\/g>/g)) {
    const rects = [];
    for (const r of g[2].matchAll(/<rect\b([^>]*?)\/?>/g)) {
      const rgb = parseColor(attr(r[1], "fill"));
      if (!rgb) continue;
      rects.push({ x: Number(attr(r[1], "x") || 0), y: Number(attr(r[1], "y") || 0), w: Number(attr(r[1], "width") || 0), h: Number(attr(r[1], "height") || 0), rgb });
    }
    frames.set(Number(g[1]), { rects, durMs: 0, stops: null });
  }
  if (!frames.size) throw new Error("no cm-frame groups found");

  const keyframes = new Map();
  for (const k of text.matchAll(/@keyframes ([\w-]+) \{((?:\s*[\d.]+% \{ opacity: [\d.]+; \})+)\s*\}/g)) {
    const stops = [...k[2].matchAll(/([\d.]+)% \{ opacity: ([\d.]+); \}/g)].map((m) => ({ at: Number(m[1]) / 100, on: Number(m[2]) >= 0.5 }));
    keyframes.set(k[1], stops.sort((a, b) => a.at - b.at));
  }
  for (const a of text.matchAll(/\.cm-frame-(\d+) \{ animation: ([\w-]+) calc\(([\d.]+)s/g)) {
    const f = frames.get(Number(a[1]));
    if (f && keyframes.has(a[2])) {
      f.durMs = Number(a[3]) * 1000;
      f.stops = keyframes.get(a[2]);
    }
  }
  return { viewBox: vb, frames };
}

/** Visible frame ids over time: [{ ids: [..], ms }] (consecutive equal steps merged). */
function petTimeline(p) {
  const animated = [...p.frames.values()].filter((f) => f.stops);
  const total = Math.max(0, ...animated.map((f) => f.durMs));
  const ids = [...p.frames.keys()].sort((a, b) => a - b);
  const visibleAt = (t) =>
    ids.filter((id) => {
      const f = p.frames.get(id);
      if (!f.stops) return !animated.length && id === 0;
      const local = t % f.durMs;
      let on = f.stops[0].on;
      for (const s of f.stops) if (s.at * f.durMs <= local + 1e-6) on = s.on;
      return on;
    });
  if (!total) return [{ ids: visibleAt(0), ms: 1000 }];
  const cuts = new Set([0, total]);
  for (const f of animated) for (let base = 0; base < total; base += f.durMs) for (const s of f.stops) cuts.add(Math.min(total, base + s.at * f.durMs));
  const times = [...cuts].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < times.length - 1; i++) {
    const ms = times[i + 1] - times[i];
    if (ms < 1) continue;
    const vis = visibleAt(times[i]);
    const last = out[out.length - 1];
    if (last && last.ids.join() === vis.join()) last.ms += ms;
    else out.push({ ids: vis, ms });
  }
  return out;
}

/** Rasterize one timeline step (later frames paint over earlier ones). */
function rasterize(p, ids, scale = 2) {
  const [vx, vy, vw, vh] = p.viewBox;
  const W = Math.round(vw * scale);
  const H = Math.round(vh * scale);
  const rgba = new Uint8Array(W * H * 4);
  for (const id of ids) {
    for (const r of p.frames.get(id).rects) {
      const x0 = Math.max(0, Math.round((r.x - vx) * scale));
      const y0 = Math.max(0, Math.round((r.y - vy) * scale));
      const x1 = Math.min(W, Math.round((r.x + r.w - vx) * scale));
      const y1 = Math.min(H, Math.round((r.y + r.h - vy) * scale));
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const o = (y * W + x) * 4;
          rgba[o] = r.rgb[0];
          rgba[o + 1] = r.rgb[1];
          rgba[o + 2] = r.rgb[2];
          rgba[o + 3] = 255;
        }
      }
    }
  }
  return { rgba, width: W, height: H };
}

/**
 * SVG text -> transparent GIF buffer. scale 2 gives 480x440, the same canvas (and the same
 * mascot position) as the Mascot Studio GIFs, so both packs crop identically.
 */
function petSvgToGif(text, { scale = 2 } = {}) {
  const p = parsePetSvg(text);
  const steps = petTimeline(p);
  let W = 0;
  let H = 0;
  const frames = steps.map((s) => {
    const r = rasterize(p, s.ids, scale);
    W = r.width;
    H = r.height;
    return { rgba: r.rgba, delayCs: Math.max(2, Math.round(s.ms / 10)) };
  });
  return { gif: encodeGif(frames, W, H, { transparent: true }), frames: frames.length, ms: steps.reduce((a, s) => a + s.ms, 0), width: W, height: H };
}

module.exports = { parsePetSvg, petTimeline, rasterize, petSvgToGif, parseColor };
