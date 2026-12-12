"use strict";

/**
 * Orca Deck design system — SVG builders for the Ulanzi D200X.
 *   Keys: 196 x 196 px   ·   Dial slot: 126 x 140 px
 * Flat, high-contrast surfaces (GIF palette friendly), one accent per state.
 */

const { usageColor, formatReset, peakSection } = require("./orca-state");
const { L } = require("./i18n");

/** Usage window names come from orca-state in Portuguese; translate the known ones. */
const SECTION_EN = { "Sessão 5h": "5h session", Semanal: "Weekly", "Semanal Fable": "Fable weekly", Mensal: "Monthly", Plano: "Plan", "MCP mensal": "MCP monthly" };
const secLabel = (s) => L(s, SECTION_EN[s] || s);

const C = {
  bg: "#0A0A0F",
  surface: "#14141C",
  line: "#262633",
  text: "#F4F4F7",
  sub: "#A1A1B5",
  dim: "#5B5B6E",
  thinking: "#A78BFA",
  thinking2: "#60A5FA",
  executing: "#34D399",
  needs: "#FBBF24",
  approve: "#4ADE80",
  needs2: "#F97316",
  done: "#22D3EE",
  danger: "#F43F5E",
  brand: "#7DD3FC",
};

const KEY = 196;
const DW = 126;
const DH = 140;

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[ch]));
}

function clip(text, max) {
  const s = String(text ?? "");
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

function txt(x, y, s, { size = 14, weight = 600, fill = C.text, anchor = "middle", ls = 0, opacity = 1 } = {}) {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}"${ls ? ` letter-spacing="${ls}"` : ""}${opacity < 1 ? ` fill-opacity="${opacity}"` : ""}>${esc(s)}</text>`;
}

/** Key frame: dark tile, optional accent edge + glow. */
function keyShell(inner, { accent = null, glow = 0, dimmed = false } = {}) {
  const edge = accent
    ? `<rect x="5" y="5" width="186" height="186" rx="30" fill="none" stroke="${accent}" stroke-width="3" stroke-opacity="${dimmed ? 0.35 : 0.95}"/>`
    : `<rect x="5" y="5" width="186" height="186" rx="30" fill="none" stroke="${C.line}" stroke-width="2"/>`;
  const halo = glow > 0 && accent
    ? `<rect x="1.5" y="1.5" width="193" height="193" rx="33" fill="none" stroke="${accent}" stroke-width="3" stroke-opacity="${(0.15 + glow * 0.45).toFixed(2)}"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${KEY}" height="${KEY}" viewBox="0 0 ${KEY} ${KEY}">
  <rect width="${KEY}" height="${KEY}" rx="34" fill="${C.bg}"/>
  <rect x="5" y="5" width="186" height="186" rx="30" fill="${C.surface}"/>
  ${halo}${edge}
  ${inner}
</svg>`;
}

function dialShell(inner, { accent = null } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${DW}" height="${DH}" viewBox="0 0 ${DW} ${DH}">
  <rect width="${DW}" height="${DH}" rx="20" fill="${C.bg}"/>
  <rect x="3" y="3" width="${DW - 6}" height="${DH - 6}" rx="17" fill="${C.surface}" stroke="${accent || C.line}" stroke-width="${accent ? 2.5 : 1.5}"/>
  ${inner}
</svg>`;
}

/** Small "ORCA · label" header used on every key. */
function header(label, color = C.sub, { dial = false, right = "ORCA" } = {}) {
  const w = dial ? DW : KEY;
  const y = dial ? 22 : 34;
  return `<circle cx="${dial ? 16 : 26}" cy="${y - (dial ? 4 : 5)}" r="${dial ? 3 : 4}" fill="${color}"/>` +
    txt(dial ? 23 : 36, y, label, { size: dial ? 10 : 13, weight: 700, fill: color, anchor: "start", ls: 1.2 }) +
    (dial || !right || (right === "ORCA" && label.length > 9) ? "" : txt(w - 24, y, right, { size: 11, weight: 700, fill: C.dim, anchor: "end", ls: 1.5 }));
}

// ---------------------------------------------------------------- glyphs

const GLYPHS = {
  check: `<path d="M5 12.5l4.5 4.5L19 7"/>`,
  stop: `<rect x="6.5" y="6.5" width="11" height="11" rx="2.5"/>`,
  swap: `<path d="M5 8h13l-3.5-3.5M19 16H6l3.5 3.5"/>`,
  mic: `<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>`,
  spark: `<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.4 2.4M15.3 15.3l2.4 2.4M6.3 17.7l2.4-2.4M15.3 8.7l2.4-2.4"/>`,
  clip: `<rect x="6" y="4.5" width="12" height="16" rx="2"/><path d="M9.5 4.5h5v3h-5zM9 12h6M9 16h4"/>`,
  float: `<rect x="3" y="5" width="18" height="14" rx="2.5"/><rect x="11" y="11" width="7" height="5" rx="1"/>`,
  up: `<path d="M12 19V5M6 11l6-6 6 6"/>`,
  down: `<path d="M12 5v14M6 13l6 6 6-6"/>`,
  back: `<path d="M19 12H5M11 6l-6 6 6 6"/>`,
  forward: `<path d="M5 12h14M13 6l6 6-6 6"/>`,
  plug: `<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/>`,
  search: `<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>`,
  plus: `<path d="M12 5v14M5 12h14"/>`,
  file: `<path d="M7 3h7l4 4v14H7zM14 3v4h4"/>`,
  list: `<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>`,
  terminal: `<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M7 10l3 2.5L7 15M12.5 15H17"/>`,
  x: `<path d="M6 6l12 12M18 6L6 18"/>`,
  reopen: `<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4v4h4"/>`,
  globe: `<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>`,
  md: `<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 15V9l2.5 3L11 9v6M16 9v6M14 13l2 2 2-2"/>`,
  splitV: `<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M12 4v16"/>`,
  splitH: `<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 12h18"/>`,
  expand: `<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>`,
  sidebar: `<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/>`,
  sidebarR: `<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M15 4v16"/>`,
  folder: `<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z"/>`,
  branch: `<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="7" r="2"/><path d="M6 7v10M18 9c0 5-12 3-12 8"/>`,
  zoomIn: `<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3M8 11h6M11 8v6"/>`,
  zoomOut: `<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3M8 11h6"/>`,
  zoomReset: `<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3M8.5 9.5h5M8.5 12.5h5"/>`,
  gear: `<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>`,
  refresh: `<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4.5H15"/>`,
  replace: `<path d="M4 7h11M4 7l3-3M4 7l3 3M20 17H9M20 17l-3-3M20 17l-3 3"/>`,
  save: `<path d="M5 3.5h11l3.5 3.5v13.5H5zM8 3.5v5h7v-5M8 20.5v-6h8v6"/>`,
  eye: `<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>`,
  note: `<path d="M5 4h14v11.5L14.5 20H5zM14.5 20v-4.5H19M8.5 9h7M8.5 12.5h4.5"/>`,
  wrap: `<path d="M4 6h16M4 12h12.5a3 3 0 0 1 0 6H13M15 15.5l-2.5 2.5 2.5 2.5M4 18h5"/>`,
  keyboard: `<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M6 13.5h.01M18 13.5h.01M9 14.5h6"/>`,
  text: `<path d="M5 6h14M12 6v13M9 19h6"/>`,
  macro: `<path d="M13 2.5L4.5 14h7l-1 7.5 9-12h-7z"/>`,
  bolt: `<path d="M13 2.5L4.5 14h7l-1 7.5 9-12h-7z"/>`,
  usage: `<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-5"/>`,
  fleet: `<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>`,
  bell: `<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>`,
};

function glyph(name, cx, cy, size, color, stroke = 2) {
  if (String(name).startsWith("num:")) {
    const n = String(name).slice(4);
    return `<rect x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" rx="${size * 0.24}" fill="none" stroke="${color}" stroke-width="${stroke * size / 24}"/>` +
      txt(cx, cy + size * 0.24, n, { size: size * 0.62, weight: 800, fill: color });
  }
  const body = GLYPHS[name] || GLYPHS.keyboard;
  const s = size / 24;
  return `<g transform="translate(${(cx - size / 2).toFixed(2)} ${(cy - size / 2).toFixed(2)}) scale(${s.toFixed(4)})" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
}

// ---------------------------------------------------------------- shapes

function ring(cx, cy, r, pct, color, width, track = C.line) {
  const p = Math.max(0, Math.min(100, pct)) / 100;
  const circ = 2 * Math.PI * r;
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${track}" stroke-width="${width}"/>` +
    (p > 0
      ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-dasharray="${(circ * p).toFixed(2)} ${circ.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`
      : "");
}

function arc(cx, cy, r, startDeg, sweepDeg, color, width, opacity = 1) {
  const circ = 2 * Math.PI * r;
  const len = (circ * sweepDeg) / 360;
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-opacity="${opacity}" stroke-dasharray="${len.toFixed(2)} ${circ.toFixed(2)}" transform="rotate(${startDeg - 90} ${cx} ${cy})"/>`;
}

function chip(cx, y, label, color, { size = 12, pad = 10, fillOpacity = 0.16 } = {}) {
  const w = Math.max(28, label.length * size * 0.62 + pad * 2);
  return `<rect x="${(cx - w / 2).toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${size + 10}" rx="${(size + 10) / 2}" fill="${color}" fill-opacity="${fillOpacity}"/>` +
    txt(cx, y + size + 1.5, label, { size, weight: 700, fill: color });
}

// ---------------------------------------------------------------- agent status

const PHASE_STYLES = () => ({
  needs: { color: C.needs, title: L("PRECISA DE VOCÊ", "NEEDS YOU"), sub: L("Aguardando aprovação", "Waiting for approval") },
  executing: { color: C.executing, title: L("EXECUTANDO", "EXECUTING"), sub: L("Rodando ferramenta", "Running a tool") },
  thinking: { color: C.thinking, title: L("PENSANDO", "THINKING"), sub: L("Raciocinando…", "Reasoning…") },
  done: { color: C.done, title: L("CONCLUÍDO", "DONE"), sub: L("Pronto para revisar", "Ready for review") },
  idle: { color: C.dim, title: L("SEM AGENTES", "NO AGENTS"), sub: L("Nenhum agente ativo", "No active agent") },
  offline: { color: C.dim, title: L("ORCA FECHADO", "ORCA CLOSED"), sub: L("Abra o Orca", "Open Orca") },
});
const phaseStyle = (phase) => PHASE_STYLES()[phase] || PHASE_STYLES().idle;
const T = {
  closed: () => L("ORCA FECHADO", "ORCA CLOSED"),
  open: () => L("Abra o Orca", "Open Orca"),
  waiting: () => L("Agente aguardando", "Agent waiting"),
  approve: () => L("APROVAR", "APPROVE"),
  deny: () => L("NEGAR", "DENY"),
  goto: () => L("IR AO AGENTE", "GO TO AGENT"),
  standby: () => L("EM ESPERA", "STANDBY"),
};

/**
 * view = { phase, agentName, tool, workspace, extra (count of other agents), online }
 */
function statusSvg(view, frame = 0, { dial = false } = {}) {
  const phase = view.online === false ? "offline" : view.phase || "idle";
  const st = phaseStyle(phase);
  const w = dial ? DW : KEY;
  const h = dial ? DH : KEY;
  const cx = w / 2;
  const cy = dial ? 62 : 88;
  const R = dial ? 26 : 38;
  const t = (frame % 12) / 12;
  let core = "";

  if (phase === "thinking") {
    core += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${st.color}" fill-opacity="0.10"/>`;
    for (let i = 0; i < 3; i++) {
      const a = (t + i / 3) * Math.PI * 2;
      const rr = R * 0.62;
      const x = cx + rr * Math.cos(a);
      const y = cy + rr * Math.sin(a);
      const col = i === 1 ? C.thinking2 : st.color;
      core += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(dial ? 5 : 7.5) - i}" fill="${col}"/>`;
    }
    core += arc(cx, cy, R, t * 360, 300, st.color, dial ? 2 : 2.5, 0.35);
  } else if (phase === "executing") {
    core += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${st.color}" stroke-opacity="0.18" stroke-width="${dial ? 5 : 7}"/>`;
    core += arc(cx, cy, R, t * 360, 110, st.color, dial ? 5 : 7);
    core += `<path d="M${cx - R * 0.22} ${cy - R * 0.32} L${cx + R * 0.36} ${cy} L${cx - R * 0.22} ${cy + R * 0.32} Z" fill="${st.color}"/>`;
  } else if (phase === "needs") {
    const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2);
    core += `<circle cx="${cx}" cy="${cy}" r="${(R + 4 + pulse * 6).toFixed(1)}" fill="${st.color}" fill-opacity="${(0.08 + pulse * 0.12).toFixed(2)}"/>`;
    core += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${st.color}" fill-opacity="0.16" stroke="${st.color}" stroke-width="${dial ? 2.5 : 3}"/>`;
    core += glyph("bell", cx, cy, R * 1.05, st.color, 2.2);
  } else if (phase === "done") {
    core += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${st.color}" fill-opacity="0.12" stroke="${st.color}" stroke-width="${dial ? 2.5 : 3}"/>`;
    core += glyph("check", cx, cy, R * 1.1, st.color, 2.6);
  } else {
    core += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${st.color}" stroke-width="${dial ? 2 : 2.5}" stroke-dasharray="4 6"/>`;
    core += glyph(phase === "offline" ? "x" : "spark", cx, cy, R * 0.9, st.color, 2);
  }

  const title = phase === "executing" && view.tool ? clip(view.tool.toUpperCase(), dial ? 11 : 14) : st.title;
  let sub = st.sub;
  if (phase !== "offline" && phase !== "idle") {
    sub = [view.agentName, view.workspace].filter(Boolean).join(" · ") || st.sub;
  }
  const label = phase === "executing" ? L("EXECUTANDO", "EXECUTING") : phase === "needs" ? L("ATENÇÃO", "ATTENTION") : phase === "thinking" ? L("PENSANDO", "THINKING") : L("AGENTE", "AGENT");
  const extra = view.extra > 0 ? `+${view.extra}` : "";

  if (dial) {
    const inner = header(label, st.color, { dial: true }) +
      (extra ? txt(DW - 14, 22, extra, { size: 10, weight: 700, fill: C.sub, anchor: "end" }) : "") +
      core +
      txt(cx, 112, clip(title, 13), { size: title.length > 11 ? 11 : 13, weight: 800, fill: C.text }) +
      txt(cx, 127, clip(sub, 20), { size: 9, weight: 500, fill: C.sub });
    return dialShell(inner, { accent: phase === "needs" ? st.color : null });
  }
  const inner = header(label, st.color) +
    core +
    (extra ? chip(cx + 58, 120, extra, C.sub, { size: 11, pad: 6 }) : "") +
    txt(cx, 154, title, { size: title.length > 12 ? 16 : 19, weight: 800, fill: C.text }) +
    txt(cx, 175, clip(sub, 24), { size: 12, weight: 500, fill: phase === "needs" ? st.color : C.sub });
  const glow = phase === "needs" ? 0.5 + 0.5 * Math.sin(t * Math.PI * 2) : phase === "executing" || phase === "thinking" ? 0.3 : 0;
  return keyShell(inner, { accent: phase === "idle" || phase === "offline" ? null : st.color, glow });
}

/**
 * Status key with the agent's own animated GIF (one frame per call) and a status band.
 * png = data URI of a transparent frame fitted into 176x136 (area above the status band).
 */
/** Generic mascot key: transparent mascot frame on top, colored status band below. */
function mascotKeySvg(png, { label = "", color = C.sub, right = "", accent = null, glow = 0, dim = false } = {}) {
  const inner =
    `<defs><clipPath id="m"><rect x="5" y="5" width="186" height="186" rx="30"/></clipPath></defs>` +
    `<image x="10" y="8" width="176" height="136" href="${png}"${dim ? ` opacity="0.55"` : ""}/>` +
    `<rect x="5" y="146" width="186" height="45" fill="${C.bg}" clip-path="url(#m)"/>` +
    `<line x1="5" y1="146" x2="191" y2="146" stroke="${color}" stroke-opacity="0.5" stroke-width="1.5"/>` +
    `<circle cx="24" cy="168" r="5" fill="${color}"/>` +
    txt(36, 174, label, { size: label.length > 10 ? 14 : 16, weight: 800, fill: color, anchor: "start", ls: 0.6 }) +
    (right ? txt(178, 174, right, { size: 14, weight: 800, fill: accent || C.sub, anchor: "end" }) : "");
  return keyShell(inner, { accent, glow });
}

function statusMascotSvg(view, png) {
  const phase = view.online === false ? "offline" : view.phase || "idle";
  const st = phaseStyle(phase);
  const LABEL = { thinking: L("PENSANDO", "THINKING"), needs: L("ATENÇÃO", "ATTENTION"), done: L("CONCLUÍDO", "DONE"), idle: L("SEM AGENTES", "NO AGENTS"), offline: T.closed() };
  const label = phase === "executing" ? (view.tool ? clip(view.tool.toUpperCase(), 13) : L("EXECUTANDO", "EXECUTING")) : LABEL[phase] || L("AGENTE", "AGENT");
  const quiet = phase === "idle" || phase === "offline";
  return mascotKeySvg(png, {
    label,
    color: st.color,
    right: view.extra > 0 ? `+${view.extra}` : "",
    accent: quiet ? null : st.color,
    glow: phase === "needs" ? 0.6 : quiet ? 0 : 0.3,
  });
}

/** Needs You key with mascot: standby (dimmed band), alert (green "APROVAR", count), offline. */
function needsMascotSvg(view, png, frame = 0) {
  if (view.online === false) return mascotKeySvg(png, { label: T.closed(), color: C.dim, dim: true });
  if (!view.count) return mascotKeySvg(png, { label: T.standby(), color: C.dim });
  const pulse = 0.5 + 0.5 * Math.sin(((frame % 10) / 10) * Math.PI * 2);
  const f = view.first || {};
  return mascotKeySvg(png, {
    label: f.isActiveWorkspace ? T.approve() : T.goto(),
    color: C.approve,
    right: view.count > 1 ? `×${view.count}` : "",
    accent: C.approve,
    glow: pulse,
  });
}

/** Fleet key turned into "deny" while an agent waits (mascot with stop sign + whistle). */
function denyMascotSvg(view, png, frame = 0) {
  const pulse = 0.5 + 0.5 * Math.sin(((frame % 10) / 10) * Math.PI * 2);
  const f = view.first || {};
  return mascotKeySvg(png, {
    label: f.isActiveWorkspace ? T.deny() : T.goto(),
    color: C.danger,
    right: view.count > 1 ? `×${view.count}` : "",
    accent: C.danger,
    glow: pulse,
  });
}

/** Deny key without mascot: a pulsing red stop. */
function denySvg(view, frame = 0) {
  const cx = KEY / 2;
  const pulse = 0.5 + 0.5 * Math.sin(((frame % 10) / 10) * Math.PI * 2);
  const f = view.first || {};
  const inner = header(T.deny(), C.danger, { right: view.count > 1 ? `×${view.count}` : "" }) +
    `<circle cx="${cx}" cy="88" r="${(44 + pulse * 6).toFixed(1)}" fill="${C.danger}" fill-opacity="${(0.07 + pulse * 0.1).toFixed(2)}"/>` +
    `<circle cx="${cx}" cy="88" r="40" fill="${C.danger}" fill-opacity="0.18" stroke="${C.danger}" stroke-width="3"/>` +
    `<path d="M${cx - 16} 72l32 32M${cx + 16} 72l-32 32" stroke="${C.danger}" stroke-width="7" stroke-linecap="round"/>` +
    txt(cx, 151, clip([f.agentName, f.workspace].filter(Boolean).join(" · ") || T.waiting(), 22), { size: 13, weight: 700, fill: C.text }) +
    chip(cx, 162, f.isActiveWorkspace ? L("NEGAR (ESC)", "DENY (ESC)") : T.goto(), C.danger, { size: 11, pad: 8 });
  return keyShell(inner, { accent: C.danger, glow: pulse });
}

function frames(builder, count = 12, delayCs = 8) {
  const out = [];
  for (let i = 0; i < count; i++) out.push({ svg: builder(i), delayCs });
  return out;
}

// ---------------------------------------------------------------- needs you / approve

/** view = { count, first: {agentName, workspace, isActiveWorkspace}, online, mode } */
function needsSvg(view, frame = 0) {
  const cx = KEY / 2;
  if (view.online === false) {
    return keyShell(header("NEEDS YOU", C.dim) +
      glyph("bell", cx, 90, 52, C.dim, 2) +
      txt(cx, 154, T.closed(), { size: 17, weight: 800, fill: C.sub }) +
      txt(cx, 175, T.open(), { size: 12, fill: C.dim }));
  }
  if (!view.count) {
    return keyShell(header("NEEDS YOU", C.dim) +
      `<circle cx="${cx}" cy="90" r="36" fill="none" stroke="${C.line}" stroke-width="3"/>` +
      glyph("check", cx, 90, 40, C.dim, 2.4) +
      txt(cx, 154, T.standby(), { size: 18, weight: 800, fill: C.sub }) +
      txt(cx, 175, L("Nada pendente", "Nothing pending"), { size: 12, fill: C.dim }), { dimmed: true });
  }
  const t = (frame % 10) / 10;
  const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2);
  const f = view.first || {};
  const action = f.isActiveWorkspace ? T.approve() : T.goto();
  const G = C.approve;
  const inner = header("NEEDS YOU", G) +
    `<circle cx="${cx}" cy="88" r="${(44 + pulse * 6).toFixed(1)}" fill="${G}" fill-opacity="${(0.07 + pulse * 0.1).toFixed(2)}"/>` +
    `<circle cx="${cx}" cy="88" r="40" fill="${G}" fill-opacity="0.18" stroke="${G}" stroke-width="3"/>` +
    txt(cx, 104, String(view.count), { size: 46, weight: 800, fill: G }) +
    txt(cx, 151, clip([f.agentName, f.workspace].filter(Boolean).join(" · ") || T.waiting(), 22), { size: 13, weight: 700, fill: C.text }) +
    chip(cx, 162, action, G, { size: 11, pad: 8 });
  return keyShell(inner, { accent: G, glow: pulse });
}

// ---------------------------------------------------------------- fleet

function fleetSvg(view) {
  const cx = KEY / 2;
  if (view.online === false) {
    return keyShell(header(L("FROTA", "FLEET"), C.dim) + glyph("fleet", cx, 90, 52, C.dim, 2) +
      txt(cx, 154, T.closed(), { size: 17, weight: 800, fill: C.sub }) +
      txt(cx, 175, T.open(), { size: 12, fill: C.dim }));
  }
  const c = view.counts || {};
  const cells = [
    { n: c.needs || 0, label: L("PRECISA", "NEEDS"), color: C.needs },
    { n: c.executing || 0, label: L("EXECUTA", "RUNNING"), color: C.executing },
    { n: c.thinking || 0, label: L("PENSA", "THINKING"), color: C.thinking },
    { n: c.done || 0, label: L("PRONTO", "DONE"), color: C.done },
  ];
  let inner = header(L("FROTA", "FLEET"), c.needs ? C.needs : C.brand);
  cells.forEach((cell, i) => {
    const x = 16 + (i % 2) * 84;
    const y = 48 + Math.floor(i / 2) * 70;
    const on = cell.n > 0;
    inner += `<rect x="${x}" y="${y}" width="80" height="64" rx="16" fill="${on ? cell.color : C.bg}" fill-opacity="${on ? 0.16 : 1}" stroke="${on ? cell.color : C.line}" stroke-width="${on ? 2 : 1.5}"/>`;
    inner += txt(x + 40, y + 34, String(cell.n), { size: 28, weight: 800, fill: on ? cell.color : C.dim });
    inner += txt(x + 40, y + 53, cell.label, { size: 10, weight: 700, fill: on ? C.text : C.dim, ls: 0.8 });
  });
  return keyShell(inner, { accent: c.needs ? C.needs : null, glow: c.needs ? 0.6 : 0 });
}

// ---------------------------------------------------------------- usage

/** Usage providers that share a vector logo with the agent launcher. */
const PROVIDER_LOGO = { claude: "claude", gemini: "gemini", antigravity: "antigravity", opencodeGo: "opencode" };

function monogram(p, x, y, size) {
  const logo = PROVIDER_LOGO[p.key];
  if (logo) {
    return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size * 0.3}" fill="#1B1D24" stroke="${p.color}" stroke-opacity="0.55" stroke-width="1.2"/>` +
      agentMark({ logo, color: p.color, mono: p.mono }, x + size / 2, y + size / 2, size * 0.62);
  }
  return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size * 0.3}" fill="${p.color}" fill-opacity="0.18" stroke="${p.color}" stroke-width="1.5"/>` +
    txt(x + size / 2, y + size * 0.66, p.mono, { size: size * 0.44, weight: 800, fill: p.color });
}

/** provider = normalizeUsage() item; sectionIndex selects the window (-1 = peak). */
function usageSvg(provider, sectionIndex = -1, { dial = false, now = Date.now(), online = true } = {}) {
  const p = provider;
  const w = dial ? DW : KEY;
  const cx = w / 2;
  const sections = p.sections || [];
  const sec = sectionIndex >= 0 && sections[sectionIndex] ? sections[sectionIndex] : peakSection(p);
  const R = dial ? 30 : 44;
  const cy = dial ? 70 : 96;

  const head = dial
    ? monogram(p, 10, 9, 20) + txt(36, 23, clip(p.name, 11), { size: 11, weight: 700, fill: C.text, anchor: "start" })
    : monogram(p, 18, 16, 28) + txt(54, 36, clip(p.name, 12), { size: 15, weight: 700, fill: C.text, anchor: "start" }) +
      (sections.length > 1 ? txt(178, 36, `${Math.max(0, sections.indexOf(sec)) + 1}/${sections.length}`, { size: 11, weight: 700, fill: C.dim, anchor: "end" }) : "");

  let body;
  let accent = null;
  if (!online) {
    body = glyph("usage", cx, cy, R * 1.1, C.dim, 2) +
      txt(cx, dial ? 118 : 160, T.closed(), { size: dial ? 11 : 15, weight: 800, fill: C.sub }) +
      txt(cx, dial ? 130 : 178, T.open(), { size: dial ? 9 : 11, fill: C.dim });
  } else if (p.status === "unavailable" || p.status === "unknown" || (!sec && !p.prepaid && !p.configured)) {
    body = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${C.line}" stroke-width="${dial ? 5 : 7}" stroke-dasharray="3 7"/>` +
      txt(cx, cy + (dial ? 5 : 7), "—", { size: dial ? 18 : 26, weight: 700, fill: C.dim }) +
      txt(cx, dial ? 118 : 160, L("NÃO CONECTADO", "NOT CONNECTED"), { size: dial ? 10 : 14, weight: 800, fill: C.sub }) +
      txt(cx, dial ? 130 : 178, dial ? L("Orca › Contas", "Orca › Accounts") : L("Conecte em Orca › Contas", "Connect in Orca › Accounts"), { size: dial ? 9 : 11, fill: C.dim });
  } else if (p.prepaid && !sec) {
    body = glyph("usage", cx, cy - 6, R, p.color, 2.2) +
      txt(cx, cy + (dial ? 26 : 36), p.prepaid, { size: dial ? 13 : 19, weight: 800, fill: C.text }) +
      txt(cx, dial ? 128 : 176, L("Saldo pré-pago", "Prepaid balance"), { size: dial ? 9 : 12, fill: C.sub });
  } else if (!sec) {
    const label = p.status === "error" ? L("ERRO", "ERROR") : p.status === "fetching" ? L("ATUALIZANDO", "UPDATING") : L("SEM DADOS", "NO DATA");
    body = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${C.line}" stroke-width="${dial ? 5 : 7}"/>` +
      txt(cx, cy + 6, "…", { size: dial ? 18 : 24, weight: 800, fill: C.sub }) +
      txt(cx, dial ? 120 : 162, label, { size: dial ? 11 : 15, weight: 800, fill: p.status === "error" ? C.danger : C.sub });
    if (p.status === "error") accent = C.danger;
  } else {
    const col = usageColor(sec.usedPercent);
    const left = Math.max(0, 100 - Math.round(sec.usedPercent));
    const reset = formatReset(sec, now);
    const stale = p.status === "error"; // last refresh failed: numbers are from the previous reading
    body = ring(cx, cy, R, sec.usedPercent, col, dial ? 6 : 9) +
      txt(cx, cy + (dial ? 6 : 8), `${Math.round(sec.usedPercent)}%`, { size: dial ? 19 : 28, weight: 800, fill: C.text }) +
      txt(cx, cy + (dial ? 18 : 25), L("usado", "used"), { size: dial ? 8 : 10, weight: 600, fill: C.sub });
    const free = L(`${left}% livre`, `${left}% left`);
    const old = L("dados anteriores", "previous data");
    const renews = reset === "renovando" ? L("renovando", "renewing") : reset ? L(`renova ${reset}`, `resets ${reset}`) : "";
    if (dial) {
      body += txt(cx, 118, clip(secLabel(sec.label), 18), { size: 9.5, weight: 700, fill: C.text }) +
        txt(cx, 130, stale ? old : renews || free, { size: 9, fill: C.sub });
    } else {
      body += txt(cx, 162, clip(secLabel(sec.label), 22), { size: 13, weight: 700, fill: C.text }) +
        txt(cx, 180, stale ? `${free} · ${old}` : renews ? `${free} · ${renews}` : free, { size: 11, weight: 500, fill: C.sub });
    }
    if (sec.usedPercent >= 90) accent = C.danger;
    else if (sec.usedPercent >= 75) accent = C.needs;
  }
  return dial ? dialShell(head + body, { accent }) : keyShell(head + body, { accent });
}

/** Up to 4 providers as compact bars. */
function usageBoardSvg(providers, { page = 0, pages = 1, online = true, now = Date.now() } = {}) {
  let inner = header(L("USO", "USAGE"), C.brand, { right: pages > 1 ? `${page + 1}/${pages}` : "ORCA" });
  if (!online) {
    return keyShell(inner + glyph("usage", 98, 92, 52, C.dim, 2) +
      txt(98, 154, T.closed(), { size: 17, weight: 800, fill: C.sub }) + txt(98, 175, T.open(), { size: 12, fill: C.dim }));
  }
  if (!providers.length) {
    return keyShell(inner + glyph("usage", 98, 92, 52, C.dim, 2) +
      txt(98, 154, L("SEM CONTAS", "NO ACCOUNTS"), { size: 17, weight: 800, fill: C.sub }) + txt(98, 175, L("Conecte em Orca › Contas", "Connect in Orca › Accounts"), { size: 11, fill: C.dim }));
  }
  let worst = 0;
  providers.slice(0, 4).forEach((p, i) => {
    const y = 50 + i * 36;
    const sec = peakSection(p);
    const pct = sec ? sec.usedPercent : 0;
    worst = Math.max(worst, pct);
    const col = sec ? usageColor(pct) : C.dim;
    inner += monogram(p, 16, y, 24);
    inner += txt(48, y + 11, clip(p.name, 11), { size: 11, weight: 700, fill: C.text, anchor: "start" });
    inner += txt(180, y + 11, sec ? `${Math.round(pct)}%` : p.prepaid ? p.prepaid : "—", { size: 11, weight: 800, fill: sec ? col : C.sub, anchor: "end" });
    inner += `<rect x="48" y="${y + 16}" width="132" height="6" rx="3" fill="${C.line}"/>`;
    if (sec && pct > 0) inner += `<rect x="48" y="${y + 16}" width="${(132 * pct / 100).toFixed(1)}" height="6" rx="3" fill="${col}"/>`;
  });
  void now;
  return keyShell(inner, { accent: worst >= 90 ? C.danger : worst >= 75 ? C.needs : null });
}

// ---------------------------------------------------------------- shortcuts & dials

function shortcutSvg({ glyph: g = "keyboard", label = L("ATALHO", "SHORTCUT"), keys = "", accent = C.brand, flash = false } = {}) {
  const cx = KEY / 2;
  const inner =
    `<circle cx="${cx}" cy="80" r="44" fill="${accent}" fill-opacity="${flash ? 0.32 : 0.12}"/>` +
    glyph(g, cx, 80, 50, accent, 2) +
    txt(cx, 150, clip(label, 14), { size: label.length > 10 ? 16 : 19, weight: 800, fill: C.text }) +
    (keys ? chip(cx, 160, clip(keys, 18), C.sub, { size: 11, pad: 8, fillOpacity: 0.12 }) : "");
  return keyShell(inner, { accent: flash ? accent : null, glow: flash ? 0.8 : 0 });
}

function dialSvg({ label = "DIAL", glyph: g = "terminal", left = "", right = "", push = "", lastDir = "" } = {}) {
  const cx = DW / 2;
  const accentL = lastDir === "left" ? C.brand : C.dim;
  const accentR = lastDir === "right" ? C.brand : C.dim;
  const inner = header("DIAL", C.brand, { dial: true }) +
    `<circle cx="${cx}" cy="62" r="26" fill="${C.brand}" fill-opacity="0.12"/>` +
    glyph(g, cx, 62, 30, C.brand, 2) +
    glyph("back", 18, 62, 14, accentL, 2.4) + glyph("forward", DW - 18, 62, 14, accentR, 2.4) +
    txt(cx, 108, clip(label, 13), { size: 13, weight: 800, fill: C.text }) +
    txt(cx, 124, clip(push ? `● ${push}` : `${left} / ${right}`, 20), { size: 9, fill: C.sub });
  return dialShell(inner);
}

// ---------------------------------------------------------------- profile & plugin icons

// ---------------------------------------------------------------- agent launcher

/** Vector marks for agents that have one; everything else gets a brand-colored monogram. */
function agentMark(meta, cx, cy, size) {
  if (meta.logo === "opencode") {
    // OpenCode mark (240x300 viewBox), dark-surface variant
    const h = size * 1.1;
    const s = h / 300;
    const ox = cx - (240 * s) / 2;
    const oy = cy - h / 2;
    const X = (v) => (ox + v * s).toFixed(2);
    const Y = (v) => (oy + v * s).toFixed(2);
    return `<path d="M${X(180)} ${Y(240)}H${X(60)}V${Y(120)}H${X(180)}V${Y(240)}Z" fill="#4B4B4B"/>` +
      `<path fill-rule="evenodd" d="M${X(180)} ${Y(60)}H${X(60)}V${Y(240)}H${X(180)}V${Y(60)}ZM${X(240)} ${Y(300)}H${X(0)}V${Y(0)}H${X(240)}V${Y(300)}Z" fill="#EEEEEE"/>`;
  }
  if (meta.logo === "claude") {
    const rays = [];
    for (let i = 0; i < 12; i++) {
      const a = (i * 30 + (i % 2 ? 9 : 0)) * Math.PI / 180;
      const r1 = size * 0.1;
      const r2 = size * (i % 3 === 0 ? 0.5 : 0.42);
      rays.push(`<line x1="${(cx + Math.cos(a) * r1).toFixed(1)}" y1="${(cy + Math.sin(a) * r1).toFixed(1)}" x2="${(cx + Math.cos(a) * r2).toFixed(1)}" y2="${(cy + Math.sin(a) * r2).toFixed(1)}"/>`);
    }
    return `<g stroke="${meta.color}" stroke-width="${(size * 0.09).toFixed(1)}" stroke-linecap="round">${rays.join("")}</g>`;
  }
  if (meta.logo === "gemini") {
    const r = size * 0.5;
    const k = r * 0.12;
    return `<path d="M${cx} ${cy - r}C${cx + k} ${cy - k} ${cx + k} ${cy - k} ${cx + r} ${cy}C${cx + k} ${cy + k} ${cx + k} ${cy + k} ${cx} ${cy + r}C${cx - k} ${cy + k} ${cx - k} ${cy + k} ${cx - r} ${cy}C${cx - k} ${cy - k} ${cx - k} ${cy - k} ${cx} ${cy - r}Z" fill="${meta.color}"/>`;
  }
  if (meta.logo === "antigravity") {
    // Antigravity arch (113x113 viewBox, from the app's own logo.svg) with the app icon's gradient
    const s = (size * 1.15) / 113;
    const id = `agy${Math.round(cx)}${Math.round(cy)}`;
    return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="#FF5C4D"/><stop offset="0.28" stop-color="#FFB23E"/><stop offset="0.46" stop-color="#9BD45A"/>` +
      `<stop offset="0.68" stop-color="#3FA0F5"/><stop offset="1" stop-color="#3D6CF0"/></linearGradient></defs>` +
      `<g transform="translate(${(cx - 56.5 * s).toFixed(2)} ${(cy - 56.5 * s).toFixed(2)}) scale(${s.toFixed(4)})">` +
      `<path fill="url(#${id})" d="M89.6992 93.695C94.3659 97.195 101.366 94.8617 94.9492 88.445C75.6992 69.7783 79.7825 18.445 55.8659 18.445C31.9492 18.445 36.0325 69.7783 16.7825 88.445C9.78251 95.445 17.3658 97.195 22.0325 93.695C40.1159 81.445 38.9492 59.8617 55.8659 59.8617C72.7825 59.8617 71.6159 81.445 89.6992 93.695Z"/></g>`;
  }
  const r = size * 0.5;
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${meta.color}" fill-opacity="0.16" stroke="${meta.color}" stroke-width="2.5"/>` +
    txt(cx, cy + r * 0.34, meta.mono, { size: Math.round(r * 0.95), weight: 800, fill: meta.color });
}

/** "Open agent" key: agent mark, name and the surface it launches into. */
function agentSvg({ meta, surface = "", label = "", flash = false, busy = false } = {}) {
  const cx = KEY / 2;
  const name = String(label || meta.name || "").toUpperCase();
  const surf = surface === "terminal" ? "TERMINAL" : surface === "chat" ? "CHAT" : L("PADRÃO", "DEFAULT");
  const surfColor = surface === "terminal" ? C.executing : surface === "chat" ? C.thinking : C.sub;
  const inner =
    (flash ? `<circle cx="${cx}" cy="78" r="50" fill="${meta.color}" fill-opacity="0.22"/>` : "") +
    agentMark(meta, cx, 78, 72) +
    txt(cx, 146, clip(name, 13), { size: name.length > 10 ? 15 : 18, weight: 800, fill: C.text }) +
    chip(cx, 158, busy ? L("ABRINDO…", "OPENING…") : surf, busy ? C.needs : surfColor, { size: 11, pad: 9, fillOpacity: 0.14 });
  return keyShell(inner, { accent: flash || busy ? meta.color : null, glow: flash ? 0.8 : 0 });
}

// ---------------------------------------------------------------- open Orca

/** Orca logo (resources/logo.svg of the Orca app, MIT): width w centred on cx, cy. */
const ORCA_LOGO_PATH = "m 177.81311,248.33334 c 23.82304,-41.29793 40.54045,-66.84626 49.51207,-75.66667 6.81685,-6.70196 10.07373,-8.7374 20.07265,-12.54475 34.57822,-13.16655 61.04674,-26.78733 72.37222,-37.24295 9.62924,-8.88966 9.34286,-9.01142 -23.43671,-9.964 -35.71756,-1.03796 -43.72989,0.42119 -62.17546,11.323 -16.72118,9.88265 -34.20103,30.11225 -42.74704,49.47157 -2.57353,5.82985 -14.81294,44.3056 -27.96399,87.90747 -2.86036,9.48343 -3.02466,11.71633 -0.86213,11.71633 0.44382,0 7.29659,-11.25 15.22839,-25 z m -65.14644,-8.32267 C 120,239.3326 130.5,237.50979 136,235.95998 c 5.5,-1.5498 12.25,-3.13783 15,-3.52895 2.75,-0.39111 5,-0.95485 5,-1.25275 0,-0.29789 2.15135,-7.58487 4.78078,-16.19328 8.49209,-27.80201 12.21334,-40.41629 21.13747,-71.65166 4.81891,-16.86667 11.23502,-39.185 14.25802,-49.596301 5.12803,-17.66103 5.74763,-23.07037 2.64253,-23.07037 -1.84887,0 -4.07048,6.908293 -16.72243,52.000001 -21.78975,77.65896 -20.80806,74.74393 -26.84794,79.72251 -7.5925,6.25838 -25.03916,14.82524 -36.10856,17.73044 -17.0947,4.48656 -33.410599,3.86724 -53.116765,-2.01622 -18.569242,-5.54403 -23.142662,-5.80284 -33.639754,-1.9037 -5.875424,2.18242 -9.864152,5.04363 -16.716684,11.99127 -4.95,5.0187 -9.0000001,10.02884 -9.0000001,11.13364 0,1.75174 5.9276921,2.00299 46.3333351,1.96383 25.483334,-0.0247 52.333338,-0.59969 59.666668,-1.27777 z M 252.69513,104.63708 c 12.18267,-3.48651 15.77304,-7.895503 9.63821,-11.835773 -10.19296,-6.546726 -36.19849,-1.77301 -41.19436,7.561863 -1.2556,2.3461 -0.98698,3.2037 1.68353,5.375 2.69471,2.19098 4.59991,2.47691 12.53928,1.88189 5.14899,-0.3859 12.94899,-1.72824 17.33334,-2.98298 z";
function orcaLogo(cx, cy, w, { fill = "#FFFFFF", rotate = 0 } = {}) {
  const k = w / 318.6;
  const h = 202.67 * k;
  return `<g transform="translate(${(cx - w / 2).toFixed(2)} ${(cy - h / 2).toFixed(2)}) rotate(${rotate} ${(w / 2).toFixed(1)} ${(h / 2).toFixed(1)}) scale(${k.toFixed(4)}) translate(-6.667 -70.667)"><path d="${ORCA_LOGO_PATH}" fill="${fill}"/></g>`;
}

/** Two wave lines scrolling with the frame. */
function waves(y, phase, color) {
  const line = (yy, amp, off, op, sw) => {
    let d = "";
    for (let x = 8; x <= 188; x += 4) {
      const v = yy + Math.sin((x / 28) * Math.PI + off) * amp;
      d += `${x === 8 ? "M" : "L"}${x} ${v.toFixed(1)}`;
    }
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-opacity="${op}"/>`;
  };
  return line(y, 3.2, phase, 0.9, 3) + line(y + 9, 2.4, -phase * 1.3 + 1, 0.45, 2.2);
}

/**
 * "Open Orca" key, no text: the Orca logo riding a moving sea.
 * state "idle" (animated), "busy" (launched: a ring counts down `left` of `total` seconds).
 */
function launchSvg(frame = 0, { state = "idle", left = 0, total = 0, flash = false } = {}) {
  const cx = KEY / 2;
  const t = (frame % 12) / 12;
  const ph = t * Math.PI * 2;
  const busy = state === "busy";
  const bob = busy ? 0 : Math.sin(ph) * 5;
  const rot = busy ? 0 : Math.sin(ph + 0.8) * 5;
  let inner = "";
  if (busy) {
    const R = 74;
    const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
    const len = 2 * Math.PI * R;
    inner += `<circle cx="${cx}" cy="${cx}" r="${R}" fill="none" stroke="${C.line}" stroke-width="6"/>` +
      `<circle cx="${cx}" cy="${cx}" r="${R}" fill="none" stroke="${C.brand}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(len * frac).toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 ${cx} ${cx})"/>`;
  } else if (flash) {
    inner += `<circle cx="${cx}" cy="86" r="66" fill="${C.brand}" fill-opacity="0.2"/>`;
  }
  inner += orcaLogo(cx, (busy ? 92 : 84) + bob, busy ? 104 : 140, { rotate: rot });
  inner += waves(busy ? 132 : 134, ph, C.brand) + waves(busy ? 150 : 154, ph * -1 + 2, C.brand).replace(/stroke-opacity="0.9"/, 'stroke-opacity="0.35"');
  return keyShell(inner, { accent: busy || flash ? C.brand : null, glow: flash ? 0.6 : 0 });
}

function profileIconSvg(size = 48) {
  const s = size / 24;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${size * 0.24}" fill="${C.bg}"/>
  <g transform="scale(${s})" fill="none" stroke="${C.brand}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 15c3-1 4-6 8-8 1.5 2.5 1 5 0 7 2.5-.5 5 .5 8 2-3 2.5-8 3.5-12 2.5-2-.5-3.5-1.5-4-3.5z"/>
    <circle cx="9" cy="14" r=".6" fill="${C.brand}"/>
  </g>
</svg>`;
}

function pluginIconSvg(size = 196) {
  const inner = glyph("fleet", 98, 84, 70, C.brand, 1.8) + txt(98, 164, "ORCA DECK", { size: 20, weight: 800, fill: C.text, ls: 1.5 });
  const svg = keyShell(inner, { accent: C.brand });
  return size === 196 ? svg : svg.replace(`width="${KEY}" height="${KEY}"`, `width="${size}" height="${size}"`);
}

module.exports = {
  C,
  GLYPHS,
  statusSvg,
  statusMascotSvg,
  needsMascotSvg,
  denyMascotSvg,
  denySvg,
  mascotKeySvg,
  needsSvg,
  fleetSvg,
  usageSvg,
  usageBoardSvg,
  shortcutSvg,
  dialSvg,
  agentSvg,
  agentMark,
  profileIconSvg,
  launchSvg,
  orcaLogo,
  pluginIconSvg,
  frames,
};
