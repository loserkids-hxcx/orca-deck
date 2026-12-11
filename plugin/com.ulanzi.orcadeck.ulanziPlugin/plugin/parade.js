"use strict";

/**
 * "Mascot parade" GIF for the D200X wide screen (3_2 background): a dark backdrop with mascots
 * crossing left->right and right->left, one after another. With a season, the mascots wear the
 * holiday hat and the holiday effect (snow, fireworks, ...) fills the sky.
 * Used by scripts/make-parade.js and by the seasonal wide-screen background (wide-screen.js).
 */

const fs = require("node:fs");
const path = require("node:path");
const { PARADE } = require("./mascots");
const { decodeFrames, opaqueBox, trimFrames, encodeGif } = require("./gif-tools");
const { decorate, mergeDeco, drawFx } = require("./mascot-deco");

const FRAME_CS = 8; // 12.5 fps
const CROSS_MS = 4600; // time for one mascot to cross the screen
const GAP_MS = 2900; // next mascot starts before the previous one leaves
const BG = [7, 7, 11];

/** Nearest-neighbour scale keeps pixel-art edges crisp. */
function scaleNearest(rgba, sw, sh, k) {
  const w = Math.max(1, Math.round(sw * k));
  const h = Math.max(1, Math.round(sh * k));
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(sh - 1, Math.floor(y / k));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(sw - 1, Math.floor(x / k));
      out.set(rgba.subarray((sy * sw + sx) * 4, (sy * sw + sx) * 4 + 4), (y * w + x) * 4);
    }
  }
  return { w, h, rgba: out };
}

function backdrop(W, H) {
  const img = new Uint8Array(W * H * 4);
  for (let i = 0; i < img.length; i += 4) {
    img[i] = BG[0];
    img[i + 1] = BG[1];
    img[i + 2] = BG[2];
    img[i + 3] = 255;
  }
  const put = (x, y, c, a = 1) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const o = (y * W + x) * 4;
    for (let k = 0; k < 3; k++) img[o + k] = Math.round(c[k] * a + img[o + k] * (1 - a));
  };
  // faint pixel stars (deterministic)
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 38; i++) {
    const x = Math.floor(rnd() * W);
    const y = Math.floor(rnd() * (H * 0.55));
    const a = 0.15 + rnd() * 0.35;
    put(x, y, [170, 170, 210], a);
    if (rnd() > 0.8) put(x + 1, y, [170, 170, 210], a * 0.6);
  }
  // dotted floor line
  const floor = H - 14;
  for (let x = 0; x < W; x += 6) for (let d = 0; d < 3; d++) put(x + d, floor, [217, 119, 87], 0.22);
  return { img, floor };
}

/**
 * pack: MascotPack. season: an entry of SEASONS (or null).
 * Returns { gif, names, frames, loopMs } or null when fewer than 2 mascots are installed.
 */
function buildParade(pack, { season = null, width: W = 460, height: H = 200, scale: SCALE = 0.3, names = PARADE } = {}) {
  const sprites = [];
  for (const name of names) {
    const file = pack.file(name) || [path.join(pack.dataDir, "mascot", `${name}.gif`)].find((p) => fs.existsSync(p));
    if (!file) continue;
    const d = decodeFrames(fs.readFileSync(file), { maxFrames: 24 });
    let t = trimFrames(d, opaqueBox(d), 0);
    const deco = season ? mergeDeco({ hat: season.deco.hat, hold: season.deco.hold }, null, name) : null;
    if (deco) t = decorate(t, deco);
    const frames = t.frames.map((f) => ({ ...scaleNearest(f.rgba, t.width, t.height, SCALE), delayCs: f.delayCs || 8 }));
    sprites.push({ name, frames, total: frames.reduce((s, f) => s + f.delayCs * 10, 0) || 1 });
  }
  if (sprites.length < 2) return null;

  const { img: base, floor } = backdrop(W, H);
  const loopMs = GAP_MS * sprites.length;
  const nFrames = Math.round(loopMs / (FRAME_CS * 10));
  const out = [];
  for (let k = 0; k < nFrames; k++) {
    const t = k * FRAME_CS * 10;
    const frame = Uint8Array.from(base);
    if (season) drawFx(season.deco.fx, frame, W, H, k / nFrames, 9);
    sprites.forEach((sp, j) => {
      for (const wrap of [0, loopMs]) {
        const local = t + wrap - j * GAP_MS;
        if (local < 0 || local >= CROSS_MS) continue;
        // pick the sprite frame for this moment of its own animation
        let acc = 0;
        const tt = local % sp.total;
        let f = sp.frames[0];
        for (const fr of sp.frames) {
          acc += fr.delayCs * 10;
          if (tt < acc) {
            f = fr;
            break;
          }
        }
        const p = local / CROSS_MS;
        const ltr = j % 2 === 0;
        const x0 = Math.round(ltr ? -f.w + p * (W + f.w) : W - p * (W + f.w));
        const bob = Math.round(Math.abs(Math.sin((local / 260) * Math.PI)) * 3);
        const y0 = floor - f.h + 2 - bob;
        for (let y = 0; y < f.h; y++) {
          const dy = y0 + y;
          if (dy < 0 || dy >= H) continue;
          for (let x = 0; x < f.w; x++) {
            const dx = x0 + x;
            if (dx < 0 || dx >= W) continue;
            const s = (y * f.w + x) * 4;
            if (f.rgba[s + 3] < 128) continue;
            const o = (dy * W + dx) * 4;
            frame[o] = f.rgba[s];
            frame[o + 1] = f.rgba[s + 1];
            frame[o + 2] = f.rgba[s + 2];
          }
        }
      }
    });
    out.push({ rgba: frame, delayCs: FRAME_CS });
  }
  return { gif: encodeGif(out, W, H), names: sprites.map((s) => s.name), frames: nFrames, loopMs };
}

module.exports = { buildParade };
