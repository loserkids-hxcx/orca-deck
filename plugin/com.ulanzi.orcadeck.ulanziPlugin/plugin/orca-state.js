"use strict";

const { L } = require("./i18n");

/**
 * Pure helpers that turn Orca RPC payloads into small, display-ready snapshots.
 * No I/O here, so everything is unit-testable (see scripts/test-smoke.js).
 *
 * Privacy: only state/tool/usage numbers are extracted. Prompts, messages, paths,
 * account e-mails and tokens present in the RPC payloads are deliberately dropped.
 */

// ---------------------------------------------------------------- agents

const PHASE_PRIORITY = { needs: 5, executing: 4, thinking: 3, done: 2, idle: 1, offline: 0 };

function agentPhase(agent) {
  const state = String(agent?.state || "").toLowerCase();
  if (state === "blocked" || state === "waiting") return "needs";
  if (state === "working") return agent.toolName ? "executing" : "thinking";
  if (state === "done") return "done";
  return "idle";
}

function shortTool(name) {
  const s = String(name || "").replace(/^mcp__[^_]+__/, "").replace(/[_-]+/g, " ").trim();
  return s.length > 14 ? s.slice(0, 13) + "…" : s;
}

function agentLabel(type) {
  const map = {
    claude: "Claude", codex: "Codex", gemini: "Gemini", opencode: "OpenCode", "opencode-go": "OpenCode",
    cursor: "Cursor", copilot: "Copilot", grok: "Grok", kimi: "Kimi", antigravity: "Antigravity",
    deepseek: "DeepSeek", zcode: "ZCode", muse: "Muse", minimax: "MiniMax", devin: "Devin", hermes: "Hermes",
  };
  const k = String(type || "").toLowerCase();
  return map[k] || (k ? k.charAt(0).toUpperCase() + k.slice(1) : L("Agente", "Agent"));
}

/** worktree.ps result -> { agents, counts, primary, needs, workspaces } */
/** Orca keeps an agent in "done" until the next prompt; after this long the deck treats it as idle. */
const DONE_TTL_MS = 20000;

function summarizeWorktrees(result, { now = Date.now(), doneTtlMs = DONE_TTL_MS } = {}) {
  const rows = Array.isArray(result?.worktrees) ? result.worktrees : [];
  const agents = [];
  // A paired server never says which of its workspaces is on screen. The desktop is on a remote one
  // when no local workspace is active; it is only certain which when a single one has agents.
  const onRemote = !rows.some((w) => !w.remoteHost && w.isActive && !w.isArchived);
  const remoteWithAgents = rows.filter((w) => w.remoteHost && !w.isArchived && w.agents?.length);
  const shownRemote = onRemote && remoteWithAgents.length === 1 ? remoteWithAgents[0] : null;
  for (const wt of rows) {
    if (wt.isArchived) continue;
    for (const a of Array.isArray(wt.agents) ? wt.agents : []) {
      const since = Number(a.stateStartedAt || a.updatedAt || now);
      let phase = agentPhase(a);
      if (phase === "done" && doneTtlMs > 0 && now - since > doneTtlMs) phase = "idle";
      agents.push({
        worktreeId: String(wt.worktreeId || ""),
        workspace: String(wt.displayName || wt.repo || "workspace").slice(0, 24),
        isActiveWorkspace: wt.remoteHost ? wt === shownRemote : Boolean(wt.isActive),
        remote: Boolean(wt.remoteHost),
        repo: String(wt.repo || ""),
        host: String(wt.remoteHost || ""),
        agentType: String(a.agentType || ""),
        agentName: agentLabel(a.agentType),
        phase,
        tool: phase === "executing" ? shortTool(a.toolName) : "",
        since,
        updatedAt: Number(a.updatedAt || 0),
      });
    }
  }

  const counts = { needs: 0, executing: 0, thinking: 0, done: 0, idle: 0, total: agents.length };
  for (const a of agents) counts[a.phase]++;
  counts.working = counts.executing + counts.thinking;

  const byPriority = (x, y) =>
    PHASE_PRIORITY[y.phase] - PHASE_PRIORITY[x.phase] ||
    Number(y.isActiveWorkspace) - Number(x.isActiveWorkspace) ||
    (x.phase === "needs" ? x.since - y.since : y.updatedAt - x.updatedAt);

  const sorted = agents.slice().sort(byPriority);
  // The request on screen comes first, then local ones (the most reliable jump), then the oldest.
  const reach = (a) => (a.isActiveWorkspace ? 2 : a.remote ? 0 : 1);
  const needs = agents.filter((a) => a.phase === "needs").sort((x, y) => reach(y) - reach(x) || x.since - y.since);
  const activeAgents = sorted.filter((a) => a.isActiveWorkspace);

  return {
    online: true,
    agents: sorted,
    counts,
    needs,
    primary: sorted[0] || null,
    activePrimary: activeAgents[0] || null,
    activeWorktreeId: String(rows.find((w) => !w.remoteHost && w.isActive && !w.isArchived)?.worktreeId || ""),
    workspaces: rows.filter((w) => !w.isArchived).length,
  };
}

function offlineSummary(reason = "offline") {
  return {
    online: false,
    reason,
    agents: [],
    counts: { needs: 0, executing: 0, thinking: 0, done: 0, idle: 0, total: 0, working: 0 },
    needs: [],
    primary: null,
    activePrimary: null,
    activeWorktreeId: "",
    workspaces: 0,
  };
}

// ---------------------------------------------------------------- usage

/** All providers Orca's usage bar supports, in the order Orca lists them. */
const PROVIDERS = [
  { key: "claude", id: "claude", name: "Claude", mono: "CL", color: "#D97757", refresh: "claude" },
  { key: "codex", id: "codex", name: "Codex", mono: "CX", color: "#10A37F", refresh: "codex" },
  { key: "gemini", id: "gemini", name: "Gemini", mono: "GM", color: "#5B8DEF", refresh: null },
  { key: "opencodeGo", id: "opencode-go", name: "OpenCode Go", mono: "OC", color: "#E8E3DD", refresh: "opencode-go" },
  { key: "kimi", id: "kimi", name: "Kimi", mono: "KM", color: "#8B7CF6", refresh: "kimi" },
  { key: "minimax", id: "minimax", name: "MiniMax", mono: "MM", color: "#F0506E", refresh: null },
  { key: "grok", id: "grok", name: "Grok", mono: "GK", color: "#D4D4D8", refresh: "grok" },
  { key: "antigravity", id: "antigravity", name: "Antigravity", mono: "AG", color: "#4F8EF7", refresh: "antigravity" },
  { key: "zcode", id: "zcode", name: "ZCode", mono: "ZC", color: "#38BDF8", refresh: "zcode" },
  { key: "cursor", id: "cursor", name: "Cursor", mono: "CU", color: "#A1A1AA", refresh: "cursor" },
  { key: "copilot", id: "copilot", name: "Copilot", mono: "CP", color: "#A371F7", refresh: "copilot" },
  { key: "muse", id: "muse", name: "Muse", mono: "MU", color: "#2D88FF", refresh: null },
  { key: "deepseek", id: "deepseek", name: "DeepSeek", mono: "DS", color: "#4D6BFE", refresh: "deepseek" },
];
const PROVIDER_BY_KEY = Object.fromEntries(PROVIDERS.map((p) => [p.key, p]));

const WEEKLY_MINUTES = 10080;
const SECTION_LABEL = {
  session: "Sessão 5h",
  weekly: "Semanal",
  fableWeekly: "Semanal Fable",
  monthly: "Mensal",
  plan: "Plano",
  mcp: "MCP mensal",
};

function windowLabelFromMinutes(min) {
  if (!min) return "";
  if (min === WEEKLY_MINUTES) return "Semanal";
  if (min >= 40000) return "Mensal";
  if (min >= 1440) return `${Math.round(min / 1440)}d`;
  if (min >= 60) return `${Math.round(min / 60)}h`;
  return `${min}min`;
}

/** Port of Orca's getUsageWindowSections (usage-provider-windows.ts) without null placeholders. */
function usageSections(p) {
  const out = [];
  const push = (kind, w, label) => {
    if (!w || typeof w.usedPercent !== "number") return;
    out.push({
      kind,
      label: label || SECTION_LABEL[kind] || kind,
      usedPercent: Math.max(0, Math.min(100, w.usedPercent)),
      resetsAt: typeof w.resetsAt === "number" ? w.resetsAt : null,
      resetDescription: w.resetDescription ? String(w.resetDescription).slice(0, 24) : "",
    });
  };
  if (Array.isArray(p.buckets) && p.buckets.length) {
    const weekly = p.weekly;
    const weeklyDup = weekly && p.buckets.some(
      (b) => b.windowMinutes === WEEKLY_MINUTES && b.usedPercent === weekly.usedPercent && b.resetsAt === weekly.resetsAt
    );
    const cursorPools = p.provider === "cursor" && p.buckets.some((b) => /models/i.test(String(b.name || "")));
    for (const b of p.buckets) {
      const name = String(b.name || b.group || "").slice(0, 22);
      push("bucket", b, name || b.windowName || windowLabelFromMinutes(b.windowMinutes));
    }
    if (p.monthly && !cursorPools) push(p.provider === "cursor" ? "plan" : "monthly", p.monthly);
    if (!weeklyDup && p.provider !== "copilot") push("weekly", weekly);
    return out;
  }
  push("session", p.session);
  push("weekly", p.weekly);
  push("fableWeekly", p.fableWeekly);
  push(p.provider === "zcode" ? "mcp" : "monthly", p.monthly);
  return out;
}

function prepaidText(p) {
  const bal = p.prepaidBalance;
  if (!bal || !bal.available || !Array.isArray(bal.entries) || !bal.entries.length) return "";
  const e = bal.entries[0];
  const total = Number(e.total);
  if (!Number.isFinite(total)) return "";
  return `${e.currencyCode || ""} ${total.toFixed(2)}`.trim();
}

/** accounts.list result -> array of provider usage snapshots (all 13 providers, always). */
function normalizeUsage(result) {
  const rl = result?.rateLimits || {};
  return PROVIDERS.map((meta) => {
    const p = rl[meta.key];
    if (!p || typeof p !== "object") {
      return { ...meta, status: "unknown", configured: false, sections: [], planType: "", prepaid: "", updatedAt: 0 };
    }
    const sections = usageSections(p);
    const prepaid = prepaidText(p);
    const status = String(p.status || "idle");
    const hasData = sections.length > 0 || Boolean(prepaid);
    return {
      ...meta,
      status: hasData && status !== "error" ? "ok" : status,
      configured: status !== "unavailable" || hasData,
      sections,
      planType: p.planType ? String(p.planType).slice(0, 16) : "",
      prepaid,
      failure: String(p.usageMetadata?.failureKind || ""),
      updatedAt: Number(p.updatedAt || 0),
    };
  });
}

/** Highest usage section, i.e. the one closest to the limit. */
function peakSection(provider) {
  let best = null;
  for (const s of provider.sections || []) if (!best || s.usedPercent > best.usedPercent) best = s;
  return best;
}

function formatReset(section, now = Date.now()) {
  if (!section) return "";
  if (section.resetsAt) {
    let ms = section.resetsAt - now;
    if (ms <= 0) return "renovando";
    const m = Math.round(ms / 60000);
    if (m < 60) return `${m}min`;
    const h = Math.floor(m / 60);
    if (h < 48) return `${h}h ${String(m % 60).padStart(2, "0")}m`;
    return `${Math.floor(h / 24)}d ${h % 24}h`;
  }
  return section.resetDescription || "";
}

function usageColor(pct) {
  if (pct >= 90) return "#F43F5E";
  if (pct >= 75) return "#F59E0B";
  if (pct >= 50) return "#EAB308";
  return "#22C55E";
}

module.exports = {
  agentPhase,
  summarizeWorktrees,
  offlineSummary,
  PROVIDERS,
  PROVIDER_BY_KEY,
  usageSections,
  normalizeUsage,
  peakSection,
  formatReset,
  usageColor,
  shortTool,
};
