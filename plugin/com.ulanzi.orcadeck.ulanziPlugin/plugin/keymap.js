"use strict";

const { L } = require("./i18n");

/**
 * Orca default keybindings, taken from Orca's own source
 * (src/shared/keybindings/definitions-core-*.ts). "Mod" = Ctrl on Windows/Linux, Cmd on macOS.
 * Each command may override per platform: { win: "...", mac: "..." }. null = no default binding.
 */

const COMMANDS = [
  // -- Agent ------------------------------------------------------------------
  { id: "approve", group: "Agente", label: "Aprovar / Enviar", short: "APROVAR", glyph: "check", keys: "Enter" },
  { id: "interrupt", group: "Agente", label: "Interromper agente", short: "PARAR", glyph: "stop", keys: "Esc" },
  { id: "toggleChat", group: "Agente", label: "Chat UI / Terminal", short: "CHAT / TERM", glyph: "swap", keys: { win: "Ctrl+Shift+F11", mac: "Cmd+Shift+J" } },
  { id: "dictation", group: "Agente", label: "Ditado por voz", short: "DITADO", glyph: "mic", keys: "Mod+E" },
  { id: "newAgentTab", group: "Agente", label: "Nova aba de agente", short: "NOVO AGENTE", glyph: "spark", keys: { win: null, mac: "Cmd+Alt+T" } },
  { id: "copyContext", group: "Agente", label: "Copiar contexto", short: "CONTEXTO", glyph: "clip", keys: "Mod+Alt+C" },
  { id: "floatingTerminal", group: "Agente", label: "Terminal flutuante", short: "FLUTUANTE", glyph: "float", keys: "Mod+Alt+A" },
  { id: "botPrev", group: "Agente", label: "Item anterior do bot", short: "BOT ↑", glyph: "up", keys: "Mod+Alt+Up" },
  { id: "botNext", group: "Agente", label: "Próximo item do bot", short: "BOT ↓", glyph: "down", keys: "Mod+Alt+Down" },
  { id: "plugins", group: "Agente", label: "Abrir plugins", short: "PLUGINS", glyph: "plug", keys: { win: "Ctrl+Shift+Y", mac: "Cmd+Alt+X" } },

  // -- Workspaces -------------------------------------------------------------
  { id: "searchEverything", group: "Workspaces", label: "Buscar tudo", short: "BUSCAR", glyph: "search", keys: "Mod+K" },
  { id: "createWorkspace", group: "Workspaces", label: "Criar workspace / worktree", short: "NOVO WS", glyph: "plus", keys: "Mod+N" },
  { id: "quickOpen", group: "Workspaces", label: "Ir para arquivo", short: "ARQUIVO", glyph: "file", keys: "Mod+P" },
  { id: "worktreeUp", group: "Workspaces", label: "Worktree anterior", short: "WS ↑", glyph: "up", keys: "Mod+Shift+Up" },
  { id: "worktreeDown", group: "Workspaces", label: "Próxima worktree", short: "WS ↓", glyph: "down", keys: "Mod+Shift+Down" },
  { id: "historyBack", group: "Workspaces", label: "Histórico: voltar", short: "VOLTAR", glyph: "back", keys: "Mod+Alt+Left" },
  { id: "historyForward", group: "Workspaces", label: "Histórico: avançar", short: "AVANÇAR", glyph: "forward", keys: "Mod+Alt+Right" },
  { id: "focusWorktreeList", group: "Workspaces", label: "Focar lista de worktrees", short: "LISTA WS", glyph: "list", keys: "Mod+Shift+0" },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({
    id: `workspace${n}`, group: "Workspaces", label: `Workspace ${n}`, short: `WORKSPACE`, glyph: `num:${n}`, keys: `Mod+${n}`,
  })),

  // -- Tabs -------------------------------------------------------------------
  { id: "newTerminal", group: "Abas", label: "Nova aba de terminal", short: "NOVO TERM", glyph: "terminal", keys: "Mod+T" },
  { id: "closeTab", group: "Abas", label: "Fechar aba", short: "FECHAR", glyph: "x", keys: "Mod+W" },
  { id: "reopenTab", group: "Abas", label: "Reabrir aba fechada", short: "REABRIR", glyph: "reopen", keys: "Mod+Shift+T" },
  { id: "nextTab", group: "Abas", label: "Próxima aba", short: "ABA →", glyph: "forward", keys: "Mod+Shift+]" },
  { id: "prevTab", group: "Abas", label: "Aba anterior", short: "← ABA", glyph: "back", keys: "Mod+Shift+[" },
  { id: "nextTerminalTab", group: "Abas", label: "Próximo terminal", short: "TERM →", glyph: "forward", keys: "Ctrl+PageDown" },
  { id: "prevTerminalTab", group: "Abas", label: "Terminal anterior", short: "← TERM", glyph: "back", keys: "Ctrl+PageUp" },
  { id: "recentTab", group: "Abas", label: "Aba recente", short: "RECENTE", glyph: "swap", keys: "Ctrl+Tab" },
  { id: "newBrowserTab", group: "Abas", label: "Nova aba de navegador", short: "NAVEGADOR", glyph: "globe", keys: "Mod+Shift+B" },
  { id: "newMarkdown", group: "Abas", label: "Nova nota Markdown", short: "MARKDOWN", glyph: "md", keys: "Mod+Shift+M" },
  ...[1, 2, 3, 4, 5].map((n) => ({
    id: `tab${n}`, group: "Abas", label: `Aba ${n}`, short: "ABA", glyph: `num:${n}`, keys: { win: `Alt+${n}`, mac: `Ctrl+${n}` },
  })),

  // -- Panes ------------------------------------------------------------------
  { id: "splitRight", group: "Painéis", label: "Dividir à direita", short: "DIVIDIR →", glyph: "splitV", keys: { win: "Ctrl+Shift+D", mac: "Cmd+D" } },
  { id: "splitDown", group: "Painéis", label: "Dividir abaixo", short: "DIVIDIR ↓", glyph: "splitH", keys: { win: "Alt+Shift+D", mac: "Cmd+Shift+D" } },
  { id: "focusNextPane", group: "Painéis", label: "Próximo painel", short: "PAINEL →", glyph: "forward", keys: "Mod+]" },
  { id: "focusPrevPane", group: "Painéis", label: "Painel anterior", short: "← PAINEL", glyph: "back", keys: "Mod+[" },
  { id: "expandPane", group: "Painéis", label: "Expandir / recolher painel", short: "EXPANDIR", glyph: "expand", keys: "Mod+Shift+Enter" },

  // -- View -------------------------------------------------------------------
  { id: "toggleSidebar", group: "Visualização", label: "Barra lateral", short: "SIDEBAR", glyph: "sidebar", keys: "Mod+B" },
  { id: "rightSidebar", group: "Visualização", label: "Barra lateral direita", short: "PAINEL DIR.", glyph: "sidebarR", keys: "Mod+L" },
  { id: "explorer", group: "Visualização", label: "Explorador de arquivos", short: "EXPLORER", glyph: "folder", keys: "Mod+Shift+E" },
  { id: "searchFiles", group: "Visualização", label: "Buscar nos arquivos", short: "BUSCA ARQ.", glyph: "search", keys: "Mod+Shift+F" },
  { id: "sourceControl", group: "Visualização", label: "Controle de versão", short: "GIT", glyph: "branch", keys: "Mod+Shift+G" },
  { id: "zoomIn", group: "Visualização", label: "Zoom +", short: "ZOOM +", glyph: "zoomIn", keys: "Mod+=" },
  { id: "zoomOut", group: "Visualização", label: "Zoom −", short: "ZOOM −", glyph: "zoomOut", keys: "Mod+-" },
  { id: "zoomReset", group: "Visualização", label: "Zoom 100%", short: "ZOOM 100%", glyph: "zoomReset", keys: "Mod+0" },
  { id: "settings", group: "Visualização", label: "Configurações", short: "AJUSTES", glyph: "gear", keys: { win: null, mac: "Cmd+," } },
  { id: "forceReload", group: "Visualização", label: "Recarregar janela", short: "RECARREGAR", glyph: "refresh", keys: "Mod+Shift+R" },

  // -- Editor & review --------------------------------------------------------
  { id: "find", group: "Editor e revisão", label: "Localizar", short: "LOCALIZAR", glyph: "search", keys: "Mod+F" },
  { id: "replace", group: "Editor e revisão", label: "Substituir", short: "SUBSTITUIR", glyph: "replace", keys: { win: "Ctrl+H", mac: "Cmd+Alt+F" } },
  { id: "save", group: "Editor e revisão", label: "Salvar", short: "SALVAR", glyph: "save", keys: "Mod+S" },
  { id: "markdownPreview", group: "Editor e revisão", label: "Preview Markdown", short: "PREVIEW", glyph: "eye", keys: "Mod+Shift+V" },
  { id: "nextChange", group: "Editor e revisão", label: "Próxima alteração", short: "ALTERAÇÃO ↓", glyph: "down", keys: "F7" },
  { id: "prevChange", group: "Editor e revisão", label: "Alteração anterior", short: "ALTERAÇÃO ↑", glyph: "up", keys: "Shift+F7" },
  { id: "addReviewNote", group: "Editor e revisão", label: "Nota de revisão", short: "NOTA", glyph: "note", keys: "Mod+Shift+A" },
  { id: "wordWrap", group: "Editor e revisão", label: "Quebra de linha", short: "WRAP", glyph: "wrap", keys: "Alt+Z" },
  { id: "browserReload", group: "Editor e revisão", label: "Recarregar navegador", short: "RELOAD", glyph: "refresh", keys: "Mod+R" },
];


/** English texts per command id: [label, short]. Portuguese stays in COMMANDS. */
const EN = {
  approve: ["Approve / Send", "APPROVE"],
  interrupt: ["Interrupt agent", "STOP"],
  toggleChat: ["Chat UI / Terminal", "CHAT / TERM"],
  dictation: ["Voice dictation", "DICTATE"],
  newAgentTab: ["New agent tab", "NEW AGENT"],
  copyContext: ["Copy context", "CONTEXT"],
  floatingTerminal: ["Floating terminal", "FLOATING"],
  botPrev: ["Previous bot item", "BOT ↑"],
  botNext: ["Next bot item", "BOT ↓"],
  plugins: ["Open plugins", "PLUGINS"],
  searchEverything: ["Search everything", "SEARCH"],
  createWorkspace: ["Create workspace / worktree", "NEW WS"],
  quickOpen: ["Go to file", "FILE"],
  worktreeUp: ["Previous worktree", "WS ↑"],
  worktreeDown: ["Next worktree", "WS ↓"],
  historyBack: ["History: back", "BACK"],
  historyForward: ["History: forward", "FORWARD"],
  focusWorktreeList: ["Focus worktree list", "WS LIST"],
  newTerminal: ["New terminal tab", "NEW TERM"],
  closeTab: ["Close tab", "CLOSE"],
  reopenTab: ["Reopen closed tab", "REOPEN"],
  nextTab: ["Next tab", "TAB →"],
  prevTab: ["Previous tab", "← TAB"],
  nextTerminalTab: ["Next terminal", "TERM →"],
  prevTerminalTab: ["Previous terminal", "← TERM"],
  recentTab: ["Recent tab", "RECENT"],
  newBrowserTab: ["New browser tab", "BROWSER"],
  newMarkdown: ["New Markdown note", "MARKDOWN"],
  splitRight: ["Split right", "SPLIT →"],
  splitDown: ["Split down", "SPLIT ↓"],
  focusNextPane: ["Next pane", "PANE →"],
  focusPrevPane: ["Previous pane", "← PANE"],
  expandPane: ["Expand / collapse pane", "EXPAND"],
  toggleSidebar: ["Sidebar", "SIDEBAR"],
  rightSidebar: ["Right sidebar", "RIGHT PANEL"],
  explorer: ["File explorer", "EXPLORER"],
  searchFiles: ["Search in files", "FIND IN FILES"],
  sourceControl: ["Source control", "GIT"],
  zoomIn: ["Zoom +", "ZOOM +"],
  zoomOut: ["Zoom −", "ZOOM −"],
  zoomReset: ["Zoom 100%", "ZOOM 100%"],
  settings: ["Settings", "SETTINGS"],
  forceReload: ["Reload window", "RELOAD"],
  find: ["Find", "FIND"],
  replace: ["Replace", "REPLACE"],
  save: ["Save", "SAVE"],
  markdownPreview: ["Markdown preview", "PREVIEW"],
  nextChange: ["Next change", "CHANGE ↓"],
  prevChange: ["Previous change", "CHANGE ↑"],
  addReviewNote: ["Review note", "NOTE"],
  wordWrap: ["Word wrap", "WRAP"],
  browserReload: ["Reload browser", "RELOAD"],
};
for (let n = 1; n <= 9; n++) EN[`workspace${n}`] = [`Workspace ${n}`, "WORKSPACE"];
for (let n = 1; n <= 5; n++) EN[`tab${n}`] = [`Tab ${n}`, "TAB"];
const GROUP_EN = { Agente: "Agent", Workspaces: "Workspaces", Abas: "Tabs", "Painéis": "Panes", "Visualização": "View", "Editor e revisão": "Editor & review" };
const DIAL_EN = { worktrees: "Worktrees", tabs: "Tabs", terminals: "Terminals", panes: "Panes", changes: "Changes", history: "History", bot: "Bot items", zoom: "Zoom" };

/** Texts in the current plugin language. */
const cmdLabel = (c) => (c ? L(c.label, EN[c.id]?.[0] || c.label) : "");
const cmdShort = (c) => (c ? L(c.short, EN[c.id]?.[1] || c.short) : "");
const cmdGroup = (c) => (c ? L(c.group, GROUP_EN[c.group] || c.group) : "");
const dialLabel = (id, p = DIAL_PRESETS[id]) => (p ? L(p.label, DIAL_EN[id] || p.label) : "");

const COMMAND_BY_ID = Object.fromEntries(COMMANDS.map((c) => [c.id, c]));

/** Dial presets: rotate left / right / push. */
const DIAL_PRESETS = {
  worktrees: { label: "Worktrees", glyph: "list", left: "worktreeUp", right: "worktreeDown", push: "searchEverything" },
  tabs: { label: "Abas", glyph: "terminal", left: "prevTab", right: "nextTab", push: "newTerminal" },
  terminals: { label: "Terminais", glyph: "terminal", left: "prevTerminalTab", right: "nextTerminalTab", push: "newTerminal" },
  panes: { label: "Painéis", glyph: "splitV", left: "focusPrevPane", right: "focusNextPane", push: "expandPane" },
  changes: { label: "Alterações", glyph: "branch", left: "prevChange", right: "nextChange", push: "addReviewNote" },
  history: { label: "Histórico", glyph: "back", left: "historyBack", right: "historyForward", push: "dictation" },
  bot: { label: "Itens do bot", glyph: "spark", left: "botPrev", right: "botNext", push: "approve" },
  zoom: { label: "Zoom", glyph: "zoomIn", left: "zoomOut", right: "zoomIn", push: "zoomReset" },
};

function platformKey(platform = process.platform) {
  return platform === "darwin" ? "mac" : "win";
}

/** Resolve "Mod+..." to a concrete combo for the platform. Returns null when no binding exists. */
function resolveKeys(spec, platform = process.platform) {
  const pk = platformKey(platform);
  const raw = spec && typeof spec === "object" ? spec[pk] : spec;
  if (!raw) return null;
  const mod = pk === "mac" ? "Cmd" : "Ctrl";
  return String(raw).replace(/\bMod\b/g, mod);
}

function commandKeys(id, platform = process.platform) {
  const c = COMMAND_BY_ID[id];
  return c ? resolveKeys(c.keys, platform) : null;
}

function commandsForPlatform(platform = process.platform) {
  return COMMANDS.filter((c) => resolveKeys(c.keys, platform)).map((c) => ({
    id: c.id, group: cmdGroup(c), label: cmdLabel(c), short: cmdShort(c), glyph: c.glyph, keys: resolveKeys(c.keys, platform),
    groupEn: GROUP_EN[c.group] || c.group, labelEn: EN[c.id]?.[0] || c.label,
  }));
}

/** Pretty label for the key: "Ctrl+Shift+]" or "⌘⇧]" on mac. */
function displayKeys(combo, platform = process.platform) {
  if (!combo) return "";
  if (platformKey(platform) !== "mac") return combo;
  const sym = { Cmd: "⌘", Ctrl: "⌃", Alt: "⌥", Shift: "⇧", Enter: "↩", Esc: "⎋", Up: "↑", Down: "↓", Left: "←", Right: "→" };
  return combo.split("+").map((p) => sym[p] || p).join("");
}

module.exports = { COMMANDS, COMMAND_BY_ID, DIAL_PRESETS, EN, GROUP_EN, DIAL_EN, cmdLabel, cmdShort, cmdGroup, dialLabel, resolveKeys, commandKeys, commandsForPlatform, displayKeys, platformKey };
