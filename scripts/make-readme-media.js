"use strict";

/**
 * Animated README previews -> docs/media/*.gif (demo data only).
 *
 *   node scripts/make-readme-media.js           repo media in docs/media (repo-owned art only)
 *   ... --lang en|pt                            only one language (default: both). English files are
 *                                               <name>.gif (README.md), Portuguese ones <name>-pt.gif (README.pt-BR.md)
 *   node scripts/make-readme-media.js --local   + previews with the user-imported mascots and the orca.dev
 *                                               aquarium (docs/media/deck-mascots.gif, preview.gif, mascots-*.gif)
 *
 * The default run uses repo-owned art only (plugin/orca-art.js, plugin/mascot-deco.js, MIT).
 * --local also renders previews with third-party art (Claude mascot, orca.dev aquarium): the
 * maintainer chose to publish those README previews; credits are in docs/CREDITS.md.
 */

const fs = require("node:fs");
const path = require("node:path");
const { PLUGIN_ROOT } = require("./paths");

const P = (rel) => require(path.join(PLUGIN_ROOT, rel));
const { initWasm, Resvg } = P("libs/core/vendor/resvg");
const gifTools = P("plugin/gif-tools");
const art = P("plugin/orca-art");
const { normalizeUsage } = P("plugin/orca-state");
const { agentMeta } = P("plugin/agents");
const { drawFx } = P("plugin/mascot-deco");
const { L, setLang, getLang } = P("plugin/i18n");
const suffix = () => (getLang() === "pt" ? "-pt" : "");

// ---------------------------------------------------------------- rendering (adaptive palette, unlike the device's fixed one)

let FONT = null;
async function initRenderer() {
  await initWasm(fs.readFileSync(path.join(PLUGIN_ROOT, "libs/core/vendor/resvg/index_bg.wasm")));
  const dirs = process.platform === "win32"
    ? [path.join(process.env.SystemRoot || "C:\\Windows", "Fonts", "segoeui.ttf"), path.join(process.env.SystemRoot || "C:\\Windows", "Fonts", "segoeuib.ttf")]
    : ["/System/Library/Fonts/Supplemental/Arial.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"];
  const fontBuffers = dirs.filter((p) => fs.existsSync(p)).map((p) => fs.readFileSync(p));
  const family = process.platform === "win32" ? "Segoe UI" : "Arial";
  FONT = { fontBuffers, defaultFontFamily: family, sansSerifFamily: family, loadSystemFonts: false };
}
function render(svg) {
  const r = new Resvg(svg, { font: FONT }).render();
  return { w: r.width, h: r.height, rgba: r.pixels, png: r.asPng() };
}
const PNG_CACHE = new Map();
function pngUri(svg) {
  if (!PNG_CACHE.has(svg)) PNG_CACHE.set(svg, "data:image/png;base64," + Buffer.from(render(svg).png).toString("base64"));
  return PNG_CACHE.get(svg);
}
const rgbaUri = (rgba, w, h) => "data:image/png;base64," + Buffer.from(gifTools.encodePng(rgba, w, h)).toString("base64");

const OUT = path.join(PLUGIN_ROOT, "..", "..", "docs", "media");
const WW = 460; // wide screen 3_2
const WH = 200;

// ---------------------------------------------------------------- wide screen mock

/** A neutral "your background" (gradient + sea) with the seasonal effect and a clock, like the Studio shows. */
function wideSvg(fx, t, { clock = "10:42", caption = "" } = {}) {
  const rgba = new Uint8Array(WW * WH * 4);
  if (fx) drawFx(fx, rgba, WW, WH, t, 9);
  const ph = t * Math.PI * 2;
  let sea = "";
  for (let k = 0; k < 3; k++) {
    let d = `M0 ${160 + k * 12}`;
    for (let x = 0; x <= WW; x += 10) d += ` L${x} ${(160 + k * 12 + Math.sin(x / 34 + ph * (k % 2 ? -1 : 1) + k) * 4).toFixed(1)}`;
    sea += `<path d="${d}" fill="none" stroke="${art.C.brand}" stroke-opacity="${0.5 - k * 0.14}" stroke-width="3"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WW}" height="${WH}" viewBox="0 0 ${WW} ${WH}">
  <rect width="${WW}" height="${WH}" fill="#0B1222"/>${sea}
  ${fx ? `<image x="0" y="0" width="${WW}" height="${WH}" href="${rgbaUri(rgba, WW, WH)}" style="image-rendering:pixelated"/>` : ""}
  <text x="${WW / 2}" y="112" text-anchor="middle" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="72" font-weight="700" fill="#F4F4F7">${clock}</text>
  ${caption ? `<text x="${WW - 14}" y="${WH - 12}" text-anchor="end" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="13" font-weight="700" fill="#A1A1B5">${caption}</text>` : ""}
</svg>`;
}

/** Wide screen with the Orca logo riding the sea (repo-owned art + Orca's MIT logo). */
function wideOrcaSvg(t) {
  const ph = t * Math.PI * 2;
  let sea = "";
  for (let k = 0; k < 3; k++) {
    let d = `M0 ${150 + k * 14}`;
    for (let x = 0; x <= WW; x += 10) d += ` L${x} ${(150 + k * 14 + Math.sin(x / 34 + ph * (k % 2 ? -1 : 1) + k) * 5).toFixed(1)}`;
    sea += `<path d="${d}" fill="none" stroke="${art.C.brand}" stroke-opacity="${0.85 - k * 0.25}" stroke-width="3"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WW}" height="${WH}" viewBox="0 0 ${WW} ${WH}">
  <rect width="${WW}" height="${WH}" fill="#0B1222"/>${art.orcaLogo(120, 96 + Math.sin(ph) * 6, 150, { rotate: Math.sin(ph + 0.8) * 5 })}${sea}
  <text x="330" y="112" text-anchor="middle" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="58" font-weight="700" fill="#F4F4F7">10:42</text>
</svg>`;
}

// ---------------------------------------------------------------- D200X board (13 keys + wide screen)

const CELL = 206;
const PAD = 14;
const SLOTS = ["0_0", "1_0", "2_0", "3_0", "4_0", "0_1", "1_1", "2_1", "3_1", "4_1", "0_2", "1_2", "2_2"];

/** keysAt(i) -> 13 key SVGs (or {png}) ; wideAt(i) -> data URI of the 460x200 wide frame. */
function boardFrames(n, keysAt, wideAt, { delayCs = 10, scale = 1 } = {}) {
  const W = 5 * CELL + PAD * 2 - 10;
  const H = 3 * CELL + PAD * 2 - 10;
  const frames = [];
  for (let i = 0; i < n; i++) {
    const keys = keysAt(i);
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W * scale)}" height="${Math.round(H * scale)}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" rx="28" fill="#050507"/>`;
    keys.forEach((k, j) => {
      const [c, r] = SLOTS[j].split("_").map(Number);
      s += `<image x="${PAD + c * CELL}" y="${PAD + r * CELL}" width="196" height="196" href="${k.startsWith("data:") ? k : pngUri(k)}"/>`;
    });
    const ww = 2 * CELL - 10;
    s += `<g transform="translate(${PAD + 3 * CELL} ${PAD + 2 * CELL + (196 - ww * WH / WW) / 2}) scale(${ww / WW})">` +
      `<clipPath id="wc"><rect width="${WW}" height="${WH}" rx="22"/></clipPath><image width="${WW}" height="${WH}" clip-path="url(#wc)" href="${wideAt(i)}"/></g></svg>`;
    frames.push({ svg: s, delayCs });
  }
  return frames;
}

const N = 36; // 3 acts x 12 frames: thinking -> executing -> a request waits for you

function demo(now) {
  const u = normalizeUsage({
    rateLimits: {
      claude: { provider: "claude", status: "ok", session: { usedPercent: 42, resetsAt: now + 2.4 * 3600e3 }, weekly: { usedPercent: 18 } },
      codex: { provider: "codex", status: "ok", session: { usedPercent: 12 }, weekly: { usedPercent: 35 } },
      cursor: { provider: "cursor", status: "ok", session: null, weekly: null, monthly: { usedPercent: 81, resetsAt: now + 9 * 86400e3 } },
      gemini: { provider: "gemini", status: "unavailable", session: null, weekly: null },
    },
  });
  return (k) => u.find((p) => p.key === k);
}

const ASKING = { agentName: "Claude", workspace: "api", isActiveWorkspace: true };

function deckKeys(i, by, now) {
  const act = Math.floor(i / 12);
  const f = i % 12;
  const status = act === 0
    ? art.statusSvg({ phase: "thinking", agentName: "Claude", workspace: "api" }, f)
    : act === 1
      ? art.statusSvg({ phase: "executing", tool: "Bash", agentName: "Claude", workspace: "api", extra: 1 }, f)
      : art.statusSvg({ phase: "needs", agentName: "Claude", workspace: "api" }, f);
  return [
    status,
    act === 2 ? art.needsSvg({ online: true, count: 1, first: ASKING }, f % 10) : art.needsSvg({ online: true, count: 0 }),
    act === 2 ? art.denySvg({ online: true, count: 1, first: ASKING }, f % 10) : art.fleetSvg({ online: true, counts: { executing: act === 1 ? 2 : 1, thinking: act === 0 ? 2 : 1, done: 3 } }),
    art.usageSvg(by("claude"), -1, { now }),
    art.usageBoardSvg([by("claude"), by("codex"), by("cursor")]),
    art.shortcutSvg({ glyph: "swap", label: "CHAT / TERM", keys: "Ctrl+Shift+F11" }),
    art.shortcutSvg({ glyph: "stop", label: L("INTERROMPER", "INTERRUPT"), keys: "Esc" }),
    art.agentSvg({ meta: agentMeta("claude"), surface: "chat" }),
    art.shortcutSvg({ glyph: "search", label: L("BUSCAR", "SEARCH"), keys: "Ctrl+Shift+F" }),
    art.shortcutSvg({ glyph: "plus", label: "WORKSPACE", keys: "Ctrl+N" }),
    art.launchSvg(i),
    art.shortcutSvg({ glyph: "splitV", label: L("DIVIDIR", "SPLIT"), keys: "Ctrl+Shift+D" }),
    art.shortcutSvg({ glyph: "branch", label: "GIT", keys: "Ctrl+Shift+G" }),
  ];
}

/** The 13-key contact sheet (static keys), D200X layout. */
function previewKeys(by, now) {
  return [
    art.statusSvg({ phase: "thinking", agentName: "Claude", workspace: "api" }, 2),
    art.statusSvg({ phase: "executing", tool: "Bash", agentName: "Codex", workspace: "web", extra: 2 }, 3),
    art.needsSvg({ online: true, count: 2, first: { agentName: "Claude", workspace: "api", isActiveWorkspace: false } }, 2),
    art.fleetSvg({ online: true, counts: { needs: 2, executing: 1, thinking: 1, done: 3 } }),
    art.usageSvg(by("claude"), -1, { now }),
    art.usageSvg(by("cursor"), -1, { now }),
    art.usageSvg(by("gemini"), -1, { now }),
    art.usageBoardSvg([by("claude"), by("codex"), by("cursor")]),
    art.shortcutSvg({ glyph: "swap", label: "CHAT / TERM", keys: "Ctrl+Shift+F11" }),
    art.shortcutSvg({ glyph: "splitV", label: L("DIVIDIR", "SPLIT"), keys: "Ctrl+Shift+D" }),
    art.agentSvg({ meta: agentMeta("opencode"), surface: "terminal" }),
    art.agentSvg({ meta: agentMeta("claude"), surface: "chat" }),
    art.agentSvg({ meta: agentMeta("codex"), surface: "terminal" }),
  ];
}

function writeGif(frames, name, dir = OUT) {
  const out = frames.map((f) => ({ ...render(f.svg), delayCs: f.delayCs }));
  const gif = gifTools.encodeGif(out, out[0].w, out[0].h);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${name}${suffix()}.gif`);
  fs.writeFileSync(file, gif);
  console.log(`  ${path.relative(process.cwd(), file) || name}  ${(gif.length / 1024).toFixed(0)} KB`);
}

const row = (svgs) => {
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgs.length * 206 + 10}" height="216"><rect width="100%" height="100%" rx="22" fill="#050507"/>`;
  svgs.forEach((k, i) => { s += `<g transform="translate(${10 + i * 206} 10)">${k.replace(/^<svg /, '<svg x="0" y="0" ')}</g>`; });
  return s + "</svg>";
};

// ---------------------------------------------------------------- repo media (repo-owned art only)

function repoMedia(now) {
  const by = demo(now);
  console.log("README media (repo):");
  writeGif(boardFrames(N, (i) => deckKeys(i, by, now), (i) => pngUri(wideSvg(null, i / N))), "deck");
  const keys = previewKeys(by, now);
  writeGif(boardFrames(24, () => keys, (i) => pngUri(wideOrcaSvg(i / 24)), { delayCs: 9 }), "preview");

  const keyFrames = [];
  for (let i = 0; i < 24; i++) {
    keyFrames.push({
      svg: row([
        art.statusSvg({ phase: "thinking", agentName: "Claude", workspace: "api" }, i % 12),
        art.statusSvg({ phase: "executing", tool: "Edit", agentName: "Codex", workspace: "web" }, i % 12),
        art.needsSvg({ online: true, count: 2, first: ASKING }, i % 10),
        art.denySvg({ online: true, count: 2, first: ASKING }, i % 10),
        i < 12 ? art.launchSvg(i) : art.launchSvg(0, { state: "busy", left: Math.ceil((24 - i) / 3), total: 4 }),
      ]),
      delayCs: 10,
    });
  }
  writeGif(keyFrames, "keys");

  const THEMES = [
    ["christmas", "snow", L("Natal", "Christmas")],
    ["newyear", "fireworks", L("Réveillon", "New Year")],
    ["halloween", "bats", "Halloween"],
    ["valentine", "hearts", L("Dia dos Namorados", "Valentine's Day")],
    ["junina", "bunting", L("Festa Junina", "Festa Junina (June festival)")],
    ["stpatrick", "shamrocks", "St. Patrick's Day"],
  ];
  for (const [id, fx, caption] of THEMES) {
    const fr = [];
    for (let i = 0; i < 24; i++) fr.push({ svg: wideSvg(fx, i / 24, { caption }), delayCs: 9 });
    writeGif(fr, `wide-${id}`);
  }
}

// ---------------------------------------------------------------- local media (third-party art: never committed)

/** Frame of an animation at time ms (looping). */
function frameAt(frames, ms) {
  const total = frames.reduce((a, f) => a + (f.delayCs || 10) * 10, 0) || 1;
  let t = ms % total;
  for (const f of frames) {
    t -= (f.delayCs || 10) * 10;
    if (t < 0) return f;
  }
  return frames[frames.length - 1];
}

function localMedia(now, dataDir) {
  const { MascotPack, mascotState } = P("plugin/mascots");
  const { mergeDeco, buttonMascot } = P("plugin/mascot-deco");
  const { SEASON_BY_ID } = P("plugin/seasons");
  const { buildParade } = P("plugin/parade");
  const out = OUT;
  const pack = new MascotPack({ dataDir });
  if (!pack.installed) throw new Error(`no mascot pack in ${path.join(dataDir, "mascot")} (run scripts/import-mascots.js)`);
  const by = demo(now);
  const kf = (state, deco = null) => pack.keyFrames(state, 176, 136, 36, deco);
  const btn = (glyph) => { const b = buttonMascot(glyph); return kf(b.state, mergeDeco(null, b, b.state)); };
  console.log("README media (third-party art previews):");

  // 1) 13 mascot keys + the mascot parade on the wide screen
  const parade = buildParade(pack, {});
  const pd = gifTools.decodeFrames(parade.gif);
  const pUris = pd.frames.filter((_, k) => k % 2 === 0).map((f) => rgbaUri(f.rgba, pd.width, pd.height));
  const pDelay = (pd.frames[0].delayCs || 10) * 2;
  const keys = [
    [kf(mascotState("thinking")), (p) => art.statusMascotSvg({ phase: "thinking", agentName: "Claude" }, p)],
    [kf("greeting"), (p, i) => art.needsMascotSvg({ online: true, count: 1, first: ASKING }, p, i)],
    [btn("stop"), (p, i) => art.denyMascotSvg({ online: true, count: 1, first: ASKING }, p, i)],
    [null, () => art.usageSvg(by("claude"), -1, { now })],
    [null, () => art.usageBoardSvg([by("claude"), by("codex"), by("cursor")])],
    [kf(mascotState("executing", "Bash")), (p) => art.statusMascotSvg({ phase: "executing", tool: "Bash", agentName: "Claude" }, p)],
    [btn("search"), (p) => art.mascotKeySvg(p, { label: L("BUSCAR", "SEARCH"), color: art.C.brand })],
    [btn("save"), (p) => art.mascotKeySvg(p, { label: L("SALVAR", "SAVE"), color: art.C.brand })],
    [btn("gear"), (p) => art.mascotKeySvg(p, { label: L("CONFIG", "SETTINGS"), color: art.C.brand })],
    [btn("plus"), (p) => art.mascotKeySvg(p, { label: "WORKSPACE", color: art.C.brand })],
    [kf("idle"), (p) => art.mascotKeySvg(p, { label: L("ABRIR ORCA", "OPEN ORCA"), color: art.C.brand })],
    [btn("branch"), (p) => art.mascotKeySvg(p, { label: "GIT", color: art.C.brand })],
    [btn("mic"), (p) => art.mascotKeySvg(p, { label: L("DITADO", "DICTATE"), color: art.C.brand })],
  ];
  const keysAt = (i) => keys.map(([fr, fn]) => (fr ? fn(frameAt(fr, i * pDelay * 10).png, i) : fn()));
  writeGif(boardFrames(pUris.length, keysAt, (i) => pUris[i], { delayCs: pDelay, scale: 0.55 }), "deck-mascots", out);

  // 2) preview with the orca.dev aquarium on the wide screen
  const aqFile = path.join(dataDir, "orca-aquarium.gif");
  if (fs.existsSync(aqFile)) {
    const ad = gifTools.decodeFrames(fs.readFileSync(aqFile));
    const aUris = ad.frames.filter((_, k) => k % 2 === 0).map((f) => rgbaUri(f.rgba, ad.width, ad.height));
    const pk = previewKeys(by, now).map((s) => pngUri(s));
    writeGif(boardFrames(aUris.length, () => pk, (i) => aUris[i], { delayCs: (ad.frames[0].delayCs || 10) * 2, scale: 0.55 }), "preview", out);
  } else {
    console.log("  (preview.gif keeps the Orca-logo wide screen: run scripts/make-aquarium.js first)");
  }

  // 3) mascot examples: everyday states and seasonal outfits
  const labelled = (list) => list.map(([state, label, color, deco]) => [kf(state, deco), label, color]);
  const normal = labelled([
    [mascotState("thinking"), L("PENSANDO", "THINKING"), art.C.thinking],
    [mascotState("executing", "Bash"), "TERMINAL", art.C.executing],
    [mascotState("executing", "Edit"), L("ESCREVENDO", "WRITING"), art.C.executing],
    [mascotState("executing", "WebSearch"), L("NA WEB", "ON THE WEB"), art.C.executing],
    [mascotState("done"), L("CONCLUÍDO", "DONE"), art.C.done],
    ["asleep", L("DORMINDO", "SLEEPING"), art.C.dim],
  ]);
  const S = (id, state = "idle") => mergeDeco(SEASON_BY_ID[id].deco, null, state);
  const seasonal = labelled([
    ["idle", L("NATAL", "CHRISTMAS"), "#F43F5E", S("christmas")],
    ["idle", L("RÉVEILLON", "NEW YEAR"), "#FBBF24", S("newyear")],
    ["idle", L("PÁSCOA", "EASTER"), "#F9A8D4", S("easter")],
    ["idle", L("FESTA JUNINA", "JUNE FEST"), "#FB923C", S("junina")],
    ["idle", "HALLOWEEN", "#F97316", S("halloween")],
    ["idle", L("NAMORADOS", "VALENTINE'S"), "#F43F5E", S("valentine")],
  ]);
  for (const [name, list] of [["mascots-everyday", normal], ["mascots-seasonal", seasonal]]) {
    const fr = [];
    for (let i = 0; i < 48; i++) fr.push({ svg: row(list.map(([frames, label, color]) => art.mascotKeySvg(frameAt(frames, i * 100).png, { label, color }))), delayCs: 10 });
    writeGif(fr, name, out);
  }
}

async function main() {
  await initRenderer();
  const now = Date.now();
  const li = process.argv.indexOf("--lang");
  const langs = li > 0 && ["en", "pt"].includes(process.argv[li + 1]) ? [process.argv[li + 1]] : ["en", "pt"];
  const dataDir = process.platform === "win32"
    ? path.join(process.env.APPDATA || "", "orca-deck")
    : path.join(require("node:os").homedir(), "Library", "Application Support", "orca-deck");
  for (const lang of langs) {
    setLang(lang);
    console.log(`== ${lang === "en" ? "English (README.md)" : "Português (README.pt-BR.md)"}`);
    repoMedia(now);
    if (process.argv.includes("--local")) localMedia(now, dataDir);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
