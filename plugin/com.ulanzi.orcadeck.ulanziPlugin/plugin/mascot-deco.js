"use strict";

/**
 * Mascot dress-up: our own pixel-art props (hats, held signs/tools, particle effects) drawn on
 * top of the mascot frames. This art is original to Orca Deck (MIT, like the rest of the repo);
 * the mascots themselves are never bundled (see plugin/mascots.js).
 *
 * Every frame is analysed to find the mascot's body (its orange #DD775B pixels): the top of the
 * head gets the hat, the end of the widest row (the arm) holds the prop, so props follow the
 * animation (jumps, dances, waves). The prop "pixel" scales with the head so it matches the
 * mascot's own pixel grid.
 *
 * deco = { hat?, hold?, face?, fx? } (names from PROPS / FX below)
 */

const PAL = {
  R: [215, 38, 61], // red
  r: [150, 24, 40], // dark red
  W: [255, 253, 245], // white
  G: [46, 158, 79], // green
  g: [24, 104, 52], // dark green
  Y: [242, 193, 78], // gold
  O: [242, 140, 40], // orange
  B: [122, 74, 42], // brown
  b: [227, 185, 95], // straw
  K: [40, 36, 44], // near black
  D: [92, 84, 96], // dark grey
  S: [176, 184, 194], // silver
  C: [86, 182, 232], // light blue
  N: [45, 91, 168], // navy
  P: [242, 141, 178], // pink
  p: [142, 91, 216], // purple
  L: [190, 235, 160], // pastel green
  Q: [255, 230, 140], // pastel yellow
  V: [200, 170, 255], // pastel purple
};

/**
 * kind: "hat" (bottom row sits on the head), "hold" (grip cell goes to the hand),
 * "face" (beside the head, under the eyes).
 */
const PROPS = {
  // ---------- seasonal hats
  santaHat: { kind: "hat", grid: [
    "........WW..",
    ".......RWW..",
    "......RRR...",
    ".....RRRR...",
    "...RRRRRRR..",
    "..RRRRRRRRR.",
    ".WWWWWWWWWW.",
    ".WWWWWWWWWW.",
  ] },
  partyHat: { kind: "hat", grid: [
    ".....Y.....",
    "....YYY....",
    ".....p.....",
    "....pCp....",
    "....CpC....",
    "...pCpCp...",
    "...CpCpC...",
    "..pCpCpCp..",
    ".YYYYYYYYY.",
  ] },
  bunnyEars: { kind: "hat", grid: [
    "..WW....WW..",
    ".WPPW..WPPW.",
    ".WPPW..WPPW.",
    ".WPPW..WPPW.",
    ".WPPW..WPPW.",
    "..WW....WW..",
    "..WW....WW..",
  ] },
  leprechaunHat: { kind: "hat", grid: [
    "...GGGGGG...",
    "...GGGGGG...",
    "...GGGGGG...",
    "...KKYYKK...",
    "...KKYYKK...",
    "..GGGGGGGG..",
    "GGGGGGGGGGGG",
  ] },
  heartBand: { kind: "hat", grid: [
    "RR.RR..RR.RR",
    "RRRRR..RRRRR",
    ".RRR....RRR.",
    "..R......R..",
    "..D......D..",
    "..D......D..",
    ".DDDDDDDDDD.",
  ] },
  strawHat: { kind: "hat", grid: [
    "....bbbb....",
    "...bbbbbb...",
    "...bbbbbb...",
    "...RRRRRR...",
    "bbbbbbbbbbbb",
    "BbBbBbBbBbBb",
  ] },
  pilgrimHat: { kind: "hat", grid: [
    "...DDDDDD...",
    "...DDDDDD...",
    "...DDDDDD...",
    "...KKYYKK...",
    "...KKYYKK...",
    "DDDDDDDDDDDD",
  ] },
  witchHat: { kind: "hat", grid: [
    "........pp..",
    ".......ppp..",
    "......ppp...",
    ".....pppp...",
    "....ppppp...",
    "....pppppp..",
    "...OOOOOOO..",
    "pppppppppppp",
  ] },

  // ---------- held props (grip = hand cell)
  stopSign: { kind: "hold", grip: [3, 9], grid: [
    "..RRRR..",
    ".RRRRRR.",
    "RRRRRRRR",
    "RWWWWWWR",
    "RWWWWWWR",
    "RRRRRRRR",
    ".RRRRRR.",
    "..RRRR..",
    "...SS...",
    "...SS...",
  ] },
  magnifier: { kind: "hold", grip: [0, 8], grid: [
    "...SSSS..",
    "..SCCCCS.",
    ".SCWWCCCS",
    ".SCWCCCCS",
    ".SCCCCCCS",
    "..SCCCCS.",
    ".BSSSS...",
    "BB.......",
    "B........",
  ] },
  checkSign: { kind: "hold", grip: [3, 9], grid: [
    "..GGGG..",
    ".GGGGGG.",
    "GGGGGGWG",
    "GGGGGWWG",
    "GWGGWWGG",
    "GWWWWGGG",
    ".GWWGGG.",
    "..GGGG..",
    "...SS...",
    "...SS...",
  ] },
  xSign: { kind: "hold", grip: [3, 9], grid: [
    "..RRRR..",
    ".RRRRRR.",
    "RWWRRWWR",
    "RRWWWWRR",
    "RRRWWRRR",
    "RRWWWWRR",
    ".WWRRWW.",
    "..RRRR..",
    "...SS...",
    "...SS...",
  ] },
  plusSign: { kind: "hold", grip: [3, 9], grid: [
    "..GGGG..",
    ".GGWWGG.",
    "GGGWWGGG",
    "GWWWWWWG",
    "GWWWWWWG",
    "GGGWWGGG",
    ".GGWWGG.",
    "..GGGG..",
    "...SS...",
    "...SS...",
  ] },
  floppy: { kind: "hold", grip: [0, 6], grid: [
    "NNSSSSNN",
    "NNSSKSNN",
    "NNSSSSNN",
    "NNNNNNNN",
    "NWWWWWWN",
    "NWWWWWWN",
    "NWWWWWWN",
    "NNNNNNNN",
  ] },
  wrench: { kind: "hold", grip: [0, 8], grid: [
    "....S..S",
    "....SS.S",
    ".....SSS",
    "....SSS.",
    "...SSS..",
    "..SSS...",
    ".SSS....",
    "SSS.....",
    "SS......",
  ] },
  mic: { kind: "hold", grip: [2, 7], grid: [
    ".SSS.",
    "SDSDS",
    "SSSSS",
    "SDSDS",
    ".SSS.",
    "..D..",
    "..D..",
    "..D..",
  ] },
  wand: { kind: "hold", grip: [3, 10], grid: [
    "...Y...",
    "...Y...",
    "..YYY..",
    "YYYYYYY",
    ".YYYYY.",
    "..YYY..",
    ".YY.YY.",
    "YY...YY",
    "...B...",
    "...B...",
    "...B...",
  ] },
  folder: { kind: "hold", grip: [0, 4], grid: [
    "OOO.....",
    "OOOOOOOO",
    "YYYYYYYY",
    "YYYYYYYY",
    "YYYYYYYY",
    "YYYYYYYY",
  ] },
  egg: { kind: "hold", grip: [0, 5], grid: [
    "..PP..",
    ".PPPP.",
    "PPPPPP",
    "CCCCCC",
    "PYPYPY",
    "PPPPPP",
    ".PPPP.",
    "..PP..",
  ] },
  pumpkin: { kind: "hold", grip: [0, 4], grid: [
    "...G...",
    ".OOGOO.",
    "OOOOOOO",
    "OKOOOKO",
    "OOOOOOO",
    "OKKKKKO",
    ".OOOOO.",
  ] },

  // ---------- face
  whistle: { kind: "face", grid: [
    "SSSSD",
    "SSS..",
  ] },
};

// arrow signs for the four directions (blue board on a pole)
const ARROW_RIGHT = [
  "CCCCCCCC",
  "CCCCWCCC",
  "CCCCWWCC",
  "CWWWWWWC",
  "CWWWWWWC",
  "CCCCWWCC",
  "CCCCWCCC",
  "CCCCCCCC",
];
const rotCcw = (g) => g.map((_, r) => g.map((row) => row[g.length - 1 - r]).join(""));
const mirror = (g) => g.map((row) => [...row].reverse().join(""));
const POLE = ["...SS...", "...SS..."];
for (const [name, board] of Object.entries({
  arrowRight: ARROW_RIGHT,
  arrowLeft: mirror(ARROW_RIGHT),
  arrowUp: rotCcw(ARROW_RIGHT),
  arrowDown: rotCcw(rotCcw(rotCcw(ARROW_RIGHT))),
})) {
  PROPS[name] = { kind: "hold", grip: [3, 9], grid: [...board, ...POLE] };
}

/** Variations that already wear something on the head: no seasonal hat on top of it. */
const HAS_HAT = /(hat|crown|nightcap|propeller|cap)$/;

/** Shortcut glyph -> button mascot (base animation + prop). */
const BUTTON_MASCOTS = {
  stop: { state: "idle", hold: "stopSign", face: "whistle" },
  search: { state: "idle", hold: "magnifier" },
  zoomIn: { state: "idle", hold: "magnifier" },
  zoomOut: { state: "idle", hold: "magnifier" },
  zoomReset: { state: "idle", hold: "magnifier" },
  check: { state: "greeting", hold: "checkSign" },
  x: { state: "idle", hold: "xSign" },
  plus: { state: "idle", hold: "plusSign" },
  spark: { state: "greeting", hold: "wand" },
  save: { state: "idle", hold: "floppy" },
  gear: { state: "idle", hold: "wrench" },
  mic: { state: "idle", hold: "mic" },
  folder: { state: "idle", hold: "folder" },
  file: { state: "idle", hold: "folder" },
  up: { state: "idle", hold: "arrowUp" },
  down: { state: "idle", hold: "arrowDown" },
  back: { state: "idle", hold: "arrowLeft" },
  forward: { state: "idle", hold: "arrowRight" },
  terminal: { state: "running-commands" },
  globe: { state: "searching-web" },
  branch: { state: "committing" },
  note: { state: "writing" },
  md: { state: "writing" },
  replace: { state: "writing" },
  eye: { state: "reading" },
  keyboard: { state: "typing" },
  text: { state: "typing" },
  macro: { state: "typing" },
  swap: { state: "walking" },
  refresh: { state: "thinking" },
  reopen: { state: "walking" },
  list: { state: "plan-progress" },
};
const buttonMascot = (glyph) => BUTTON_MASCOTS[glyph] || { state: "idle" };

// ------------------------------------------------------------------ body analysis

const isBody = (p, i) => p[i + 3] > 128 && Math.abs(p[i] - 221) < 40 && Math.abs(p[i + 1] - 119) < 40 && Math.abs(p[i + 2] - 91) < 40;

/** Longest run of body pixels in a row (gaps up to `gap` px, e.g. the eyes, are bridged). */
function rowSpan(p, W, y, gap = 30) {
  let best = null;
  let cur = null;
  let lastX = -1e9;
  for (let x = 0; x < W; x++) {
    if (!isBody(p, (y * W + x) * 4)) continue;
    if (cur && x - lastX <= gap) cur.x1 = x;
    else {
      cur = { x0: x, x1: x };
    }
    lastX = x;
    if (!best || cur.x1 - cur.x0 > best.x1 - best.x0) best = { ...cur };
  }
  return best;
}

/** Head top/centre/width and the hand (end of the widest row) of one frame, or null. */
function bodyInfo(rgba, W, H) {
  const spans = [];
  let maxLen = 0;
  for (let y = 0; y < H; y++) {
    const s = rowSpan(rgba, W, y);
    spans.push(s);
    if (s) maxLen = Math.max(maxLen, s.x1 - s.x0 + 1);
  }
  if (maxLen < 12) return null;
  let top = -1;
  for (let y = 0; y < H; y++) if (spans[y] && spans[y].x1 - spans[y].x0 + 1 >= maxLen * 0.45) { top = y; break; }
  if (top < 0) return null;
  const head = spans[Math.min(H - 1, top + 4)] || spans[top];
  let armY = top;
  let arm = spans[top];
  for (let y = top; y < H; y++) if (spans[y] && spans[y].x1 - spans[y].x0 > arm.x1 - arm.x0) { arm = spans[y]; armY = y; }
  let bottom = top;
  for (let y = top; y < H; y++) if (spans[y]) bottom = y;
  return { top, bottom, headX0: head.x0, headX1: head.x1, cx: (head.x0 + head.x1) / 2, headW: head.x1 - head.x0 + 1, armY, armX1: arm.x1 };
}

// ------------------------------------------------------------------ particles

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SPRITES = {
  dot: ["X"],
  flake: [".X.", "XXX", ".X."],
  heart: ["X.X", "XXX", ".X."],
  shamrock: ["X.X", ".X.", ".X."],
  leaf: ["XX", "XX"],
  bat: ["X...X", "XX.XX", ".XXX."],
  egg: [".X.", "XXX", "XXX", ".X."],
};

/**
 * fx: { sprite, colors, count, motion: "fall" | "rise" | "fly", size (x cell), sway }
 * Positions are periodic in the loop phase t (0..1), so the GIF loops seamlessly.
 */
const FX = {
  snow: { sprite: ["dot", "flake"], colors: ["W", "W", "C"], count: 22, motion: "fall", size: 0.5, sway: 1 },
  pastel: { sprite: ["egg", "dot"], colors: ["P", "L", "Q", "V", "C"], count: 12, motion: "fall", size: 0.45, sway: 0.5 },
  hearts: { sprite: ["heart"], colors: ["R", "P", "P"], count: 10, motion: "rise", size: 0.55, sway: 1 },
  shamrocks: { sprite: ["shamrock", "dot"], colors: ["G", "g", "Y"], count: 14, motion: "fall", size: 0.55, sway: 1 },
  leaves: { sprite: ["leaf", "dot"], colors: ["O", "B", "Y", "r"], count: 16, motion: "fall", size: 0.55, sway: 2 },
  bats: { sprite: ["bat"], colors: ["p", "p", "D"], count: 5, motion: "fly", size: 0.5, sway: 1.5 },
  confetti: { sprite: ["dot"], colors: ["R", "Y", "C", "G", "P", "p"], count: 26, motion: "fall", size: 0.45, sway: 1.5 },
  fireworks: { special: "fireworks" },
  bunting: { special: "bunting" },
};

function fillRect(dst, W, H, x, y, w, h, rgb) {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(W, Math.round(x + w));
  const y1 = Math.min(H, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const o = (yy * W + xx) * 4;
      dst[o] = rgb[0];
      dst[o + 1] = rgb[1];
      dst[o + 2] = rgb[2];
      dst[o + 3] = 255;
    }
  }
}

function drawSprite(dst, W, H, sprite, x, y, cell, rgb) {
  sprite.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) if (row[c] !== ".") fillRect(dst, W, H, x + c * cell, y + r * cell, cell, cell, rgb);
  });
}

function drawFx(name, dst, W, H, t, cell, seed = 7) {
  const fx = FX[name];
  if (!fx) return;
  const rand = rng(seed + name.length * 101);
  if (fx.special === "fireworks") {
    const colors = ["Y", "R", "C", "P", "G", "W"];
    const bursts = 5;
    for (let b = 0; b < bursts; b++) {
      const bx = (0.12 + 0.76 * rand()) * W;
      const by = (0.08 + 0.42 * rand()) * H;
      const start = b / bursts;
      const rgb = PAL[colors[b % colors.length]];
      const ph = (t - start + 1) % 1;
      const life = 0.38;
      if (ph > life) continue;
      const k = ph / life;
      const R = (0.6 + 0.4 * rand()) * cell * 6 * k + cell;
      const sz = Math.max(2, cell * 0.55 * (1 - k * 0.6));
      for (let a = 0; a < 10; a++) {
        const ang = (a / 10) * Math.PI * 2;
        fillRect(dst, W, H, bx + Math.cos(ang) * R - sz / 2, by + Math.sin(ang) * R * 0.9 - sz / 2, sz, sz, rgb);
        if (k < 0.7) fillRect(dst, W, H, bx + Math.cos(ang) * R * 0.6 - sz / 4, by + Math.sin(ang) * R * 0.55 - sz / 4, sz / 2, sz / 2, PAL.W);
      }
    }
    drawFx("confetti", dst, W, H, t, cell, seed + 3);
    return;
  }
  if (fx.special === "bunting") {
    // festa junina flags on two strings across the top, gently swinging
    const colors = ["R", "Y", "G", "C", "P", "O", "p"];
    const fw = cell * 1.4;
    for (let line = 0; line < 2; line++) {
      const baseY = cell * (0.6 + line * 3.2);
      const n = Math.ceil(W / (fw * 1.25)) + 1;
      for (let i = 0; i < n; i++) {
        const x = i * fw * 1.25 + (line ? fw * 0.6 : 0);
        const sag = Math.sin((x / W) * Math.PI) * cell * 1.2;
        const swing = Math.round(Math.sin((t + i * 0.13) * Math.PI * 2) * cell * 0.15);
        const rgb = PAL[colors[(i + line * 3) % colors.length]];
        const y = baseY + sag;
        for (let r = 0; r < 3; r++) fillRect(dst, W, H, x + swing + (r * fw) / 6, y + (r * fw) / 3, fw - (r * fw) / 3, fw / 3, rgb);
        fillRect(dst, W, H, x - fw * 0.15, y - 1, fw * 1.3, Math.max(1, cell / 5), PAL.b);
      }
    }
    return;
  }
  const sz = Math.max(2, Math.round(cell * fx.size));
  for (let i = 0; i < fx.count; i++) {
    const sprite = SPRITES[fx.sprite[i % fx.sprite.length]];
    const rgb = PAL[fx.colors[i % fx.colors.length]];
    const x0 = rand() * W;
    const y0 = rand() * H;
    const speed = 1 + Math.floor(rand() * 2); // whole laps per loop -> seamless
    const phase = rand();
    const sway = Math.sin((t * speed + phase) * Math.PI * 2) * cell * fx.sway;
    const span = H + sprite.length * sz * 2;
    let x;
    let y;
    if (fx.motion === "fly") {
      const spanX = W + 5 * sz * 2;
      x = ((x0 + t * speed * spanX) % spanX) - 5 * sz;
      y = y0 * 0.6 + sway;
    } else {
      const dir = fx.motion === "rise" ? -1 : 1;
      y = ((((y0 + dir * t * speed * span) % span) + span) % span) - sprite.length * sz;
      x = x0 + sway;
    }
    drawSprite(dst, W, H, sprite, x, y, sz, rgb);
  }
}

// ------------------------------------------------------------------ decorate

/** Resample frames on a uniform timeline (particles need steady motion). */
function retime(frames, maxFrames = 36, stepMs = 100) {
  const total = Math.max(2400, frames.reduce((a, f) => a + (f.delayCs || 10) * 10, 0));
  const n = Math.max(12, Math.min(maxFrames, Math.round(total / stepMs)));
  const step = total / n;
  const starts = [];
  let acc = 0;
  for (const f of frames) {
    starts.push(acc);
    acc += (f.delayCs || 10) * 10;
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = (i * step) % acc;
    let k = 0;
    while (k + 1 < frames.length && starts[k + 1] <= t) k++;
    out.push({ rgba: frames[k].rgba, delayCs: Math.max(2, Math.round(step / 10)), src: k });
  }
  return out;
}

function decoKey(deco) {
  if (!deco) return "";
  return ["hat", "hold", "face", "fx"].map((k) => deco[k] || "-").join(",");
}

/**
 * d = { width, height, frames: [{ rgba, delayCs }] } (trimmed mascot) -> same shape, decorated,
 * on a canvas grown just enough to fit the props.
 */
function decorate(d, deco, { maxFrames = 36 } = {}) {
  if (!deco || !(deco.hat || deco.hold || deco.face || deco.fx)) return d;
  const W = d.width;
  const H = d.height;
  let frames = deco.fx ? retime(d.frames, maxFrames) : d.frames.map((f, i) => ({ ...f, src: i }));

  // body analysis per source frame (shared by retimed copies)
  const infoBySrc = new Map();
  let last = null;
  for (const f of frames) {
    if (!infoBySrc.has(f.src)) {
      const info = bodyInfo(f.rgba, W, H) || last;
      infoBySrc.set(f.src, info);
      if (info) last = info;
    }
  }
  const infos = [...infoBySrc.values()].filter(Boolean);
  if (!infos.length && !deco.fx) return d;
  const headWs = infos.map((i) => i.headW).sort((a, b) => a - b);
  const cell = Math.max(4, Math.round((headWs[Math.floor(headWs.length / 2)] || W / 3) / 10));

  const place = (info) => {
    const out = [];
    if (!info) return out;
    const add = (name, x, y) => {
      const p = PROPS[name];
      if (p) out.push({ p, x: Math.round(x), y: Math.round(y), w: p.grid[0].length * cell, h: p.grid.length * cell });
    };
    if (deco.hat && PROPS[deco.hat]) {
      const g = PROPS[deco.hat].grid;
      add(deco.hat, info.cx - (g[0].length * cell) / 2, info.top - (g.length - 1) * cell);
    }
    if (deco.hold && PROPS[deco.hold]) {
      const [gx, gy] = PROPS[deco.hold].grip;
      add(deco.hold, info.armX1 - cell * 0.5 - gx * cell, info.armY - gy * cell);
    }
    if (deco.face && PROPS[deco.face]) add(deco.face, info.cx, info.top + cell * 3);
    return out;
  };

  // grow the canvas to fit every placement
  let x0 = 0;
  let y0 = 0;
  let x1 = W;
  let y1 = H;
  const placed = frames.map((f) => place(infoBySrc.get(f.src)));
  for (const list of placed) {
    for (const q of list) {
      x0 = Math.min(x0, q.x - cell);
      y0 = Math.min(y0, q.y - cell);
      x1 = Math.max(x1, q.x + q.w + cell);
      y1 = Math.max(y1, q.y + q.h + cell);
    }
  }
  const W2 = x1 - x0;
  const H2 = y1 - y0;

  const out = frames.map((f, i) => {
    const dst = new Uint8Array(W2 * H2 * 4);
    if (deco.fx) drawFx(deco.fx, dst, W2, H2, i / frames.length, cell);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const s = (y * W + x) * 4;
        if (f.rgba[s + 3] < 128) continue;
        const o = ((y - y0) * W2 + (x - x0)) * 4;
        dst[o] = f.rgba[s];
        dst[o + 1] = f.rgba[s + 1];
        dst[o + 2] = f.rgba[s + 2];
        dst[o + 3] = 255;
      }
    }
    for (const q of placed[i]) {
      q.p.grid.forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
          const rgb = PAL[row[c]];
          if (rgb) fillRect(dst, W2, H2, q.x - x0 + c * cell, q.y - y0 + r * cell, cell, cell, rgb);
        }
      });
    }
    return { rgba: dst, delayCs: f.delayCs };
  });
  return { width: W2, height: H2, frames: out };
}

/** Seasonal deco for one variation (no hat over a hat; the button prop wins over the seasonal one). */
function mergeDeco(seasonDeco, buttonDeco, variantName = "") {
  if (!seasonDeco && !buttonDeco) return null;
  const s = seasonDeco || {};
  const b = buttonDeco || {};
  const deco = { hat: HAS_HAT.test(variantName) ? undefined : s.hat, hold: b.hold || s.hold, face: b.face, fx: s.fx };
  return deco.hat || deco.hold || deco.face || deco.fx ? deco : null;
}

module.exports = { PROPS, FX, PAL, BUTTON_MASCOTS, buttonMascot, bodyInfo, decorate, decoKey, mergeDeco, retime, drawFx };
