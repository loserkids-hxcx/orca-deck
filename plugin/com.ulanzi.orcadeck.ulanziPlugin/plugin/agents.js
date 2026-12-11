"use strict";

/**
 * TUI agents Orca can launch with the `agent.launch` RPC
 * (ids from Orca's src/shared/agent-launch/catalog/tui-agent-display-names.ts).
 * mono/color only drive the key art; `logo` selects a dedicated vector mark.
 * The agent itself must be installed on the machine; Orca reports otherwise.
 */
const AGENTS = [
  { id: "claude", name: "Claude", mono: "CL", color: "#D97757", logo: "claude" },
  { id: "codex", name: "Codex", mono: "CX", color: "#10A37F" },
  { id: "opencode", name: "OpenCode", mono: "OC", color: "#EEEEEE", logo: "opencode" },
  { id: "gemini", name: "Gemini", mono: "GM", color: "#5B8DEF", logo: "gemini" },
  { id: "antigravity", name: "Antigravity", mono: "AG", color: "#4F8EF7", logo: "antigravity" },
  { id: "copilot", name: "GitHub Copilot", mono: "CP", color: "#A371F7" },
  { id: "cursor", name: "Cursor", mono: "CU", color: "#D4D4D8" },
  { id: "grok", name: "Grok", mono: "GK", color: "#E4E4E7" },
  { id: "kimi", name: "Kimi", mono: "KM", color: "#8B7CF6" },
  { id: "zcode", name: "ZCode", mono: "ZC", color: "#38BDF8" },
  { id: "dsh", name: "DeepSeek Harness", mono: "DS", color: "#4D6BFE" },
  { id: "qwen-code", name: "Qwen Code", mono: "QW", color: "#7C6CF2" },
  { id: "minimax-code", name: "MiniMax Code", mono: "MM", color: "#F0506E" },
  { id: "muse", name: "Muse", mono: "MU", color: "#2D88FF" },
  { id: "devin", name: "Devin", mono: "DV", color: "#3DDC97" },
  { id: "aider", name: "Aider", mono: "AI", color: "#14B014" },
  { id: "goose", name: "Goose", mono: "GO", color: "#F5F5F5" },
  { id: "amp", name: "Amp", mono: "AM", color: "#F34E3F" },
  { id: "cline", name: "Cline", mono: "CN", color: "#E5E5E5" },
  { id: "kilo", name: "Kilocode", mono: "KC", color: "#F8F676" },
  { id: "kiro", name: "Kiro", mono: "KR", color: "#9046FF" },
  { id: "crush", name: "Charm Crush", mono: "CR", color: "#FF5FD2" },
  { id: "aug", name: "Auggie", mono: "AU", color: "#6EE7B7" },
  { id: "droid", name: "Droid", mono: "DR", color: "#FF7A1A" },
  { id: "continue", name: "Continue", mono: "CO", color: "#E2E2E2" },
  { id: "mistral-vibe", name: "Mistral Vibe", mono: "MV", color: "#FA520F" },
  { id: "hermes", name: "Hermes", mono: "HE", color: "#C9A227" },
  { id: "openclaude", name: "OpenClaude", mono: "OL", color: "#E08B6D" },
  { id: "claude-agent-teams", name: "Claude Teams", mono: "CT", color: "#D97757", logo: "claude" },
  { id: "codebuddy", name: "CodeBuddy", mono: "CB", color: "#3B82F6" },
  { id: "trae", name: "Trae", mono: "TR", color: "#FF4D4F" },
  { id: "qoder", name: "Qoder CLI", mono: "QD", color: "#22C55E" },
  { id: "pi", name: "Pi", mono: "PI", color: "#E5E7EB" },
  { id: "rovo", name: "Rovo Dev", mono: "RV", color: "#2684FF" },
  { id: "codebuff", name: "Codebuff", mono: "CF", color: "#A3E635" },
  { id: "jcode", name: "Jcode", mono: "JC", color: "#F59E0B" },
];

const AGENT_BY_ID = Object.fromEntries(AGENTS.map((a) => [a.id, a]));

function agentMeta(id) {
  const key = String(id || "").trim();
  return AGENT_BY_ID[key] || { id: key || "claude", name: key || "Claude", mono: key.slice(0, 2).toUpperCase() || "AI", color: "#7DD3FC" };
}

module.exports = { AGENTS, AGENT_BY_ID, agentMeta };
