"use strict";

/**
 * Regenerates every static asset of the plugin from code:
 *  - assets/icons/*.png  (196x196 library icons) and assets/states/*.png (initial key images)
 *  - assets/states/dial.png (126x140 dial canvas)
 *  - property-inspector/catalog.js (Orca command catalog for both OSes)
 */

const fs = require("node:fs/promises");
const path = require("node:path");
const { PLUGIN_ROOT } = require("./paths");
const { ArtEngine } = require(path.join(PLUGIN_ROOT, "libs/core/art-engine"));
const art = require(path.join(PLUGIN_ROOT, "plugin/orca-art"));
const { normalizeUsage } = require(path.join(PLUGIN_ROOT, "plugin/orca-state"));
const { commandsForPlatform, DIAL_PRESETS, commandKeys, displayKeys, COMMAND_BY_ID, cmdLabel, dialLabel } = require(path.join(PLUGIN_ROOT, "plugin/keymap"));
const { withLang, setLang } = require(path.join(PLUGIN_ROOT, "plugin/i18n"));
const { AGENTS, agentMeta } = require(path.join(PLUGIN_ROOT, "plugin/agents"));

async function png(engine, svg, rel) {
  const b64 = await engine.renderPngBase64(svg);
  const out = path.join(PLUGIN_ROOT, rel);
  await fs.mkdir(path.dirname(out), { recursive: true });
  await fs.writeFile(out, Buffer.from(b64.split(",")[1], "base64"));
  console.log(`  ${rel}`);
}

async function writeCatalog() {
  const plat = { win: "win32", mac: "darwin" };
  const catalog = { generatedBy: "scripts/generate-assets.js", win: [], mac: [], dialPresets: [], agents: AGENTS.map((a) => ({ id: a.id, name: a.name })) };
  for (const [k, p] of Object.entries(plat)) {
    catalog[k] = withLang("pt", () => commandsForPlatform(p)).map((c) => ({ id: c.id, group: c.group, label: c.label, groupEn: c.groupEn, labelEn: c.labelEn, display: displayKeys(c.keys, p) }));
  }
  for (const [id, preset] of Object.entries(DIAL_PRESETS)) {
    const push = COMMAND_BY_ID[preset.push];
    const entry = { id, label: preset.label, labelEn: withLang("en", () => dialLabel(id, preset)), pushLabel: push?.label || "", pushLabelEn: withLang("en", () => cmdLabel(push)) };
    for (const [k, p] of Object.entries(plat)) {
      entry[k] = {
        left: displayKeys(commandKeys(preset.left, p), p),
        right: displayKeys(commandKeys(preset.right, p), p),
        push: displayKeys(commandKeys(preset.push, p), p),
      };
    }
    catalog.dialPresets.push(entry);
  }
  const out = path.join(PLUGIN_ROOT, "property-inspector/catalog.js");
  await fs.writeFile(out, `// Generated — do not edit. Run scripts/generate-assets.js\nwindow.ORCA_CATALOG = ${JSON.stringify(catalog, null, 1)};\n`, "utf8");
  console.log("  property-inspector/catalog.js");
}

async function main() {
  const engine = new ArtEngine();
  const now = Date.now();
  const demoUsage = normalizeUsage({
    rateLimits: { claude: { provider: "claude", status: "ok", session: { usedPercent: 42, resetsAt: now + 2.5 * 3600e3 }, weekly: { usedPercent: 18 } } },
  });
  try {
    console.log("Generating assets (English, the repository default; the plugin repaints keys in the user's language):");
    setLang("en");
    await png(engine, art.pluginIconSvg(), "assets/icons/plugin.png");
    await png(engine, art.pluginIconSvg(), "assets/icons/category.png");

    await png(engine, art.statusSvg({ phase: "executing", tool: "Bash", agentName: "Claude", workspace: "app" }, 2), "assets/icons/status.png");
    await png(engine, art.statusSvg({ phase: "idle" }), "assets/states/status.png");

    await png(engine, art.needsSvg({ count: 1, first: { agentName: "Claude", workspace: "app", isActiveWorkspace: true } }, 2), "assets/icons/needsyou.png");
    await png(engine, art.needsSvg({ count: 0 }), "assets/states/needsyou.png");

    await png(engine, art.fleetSvg({ counts: { needs: 1, executing: 2, thinking: 1, done: 3 } }), "assets/icons/fleet.png");
    await png(engine, art.fleetSvg({ counts: {} }), "assets/states/fleet.png");

    await png(engine, art.usageSvg(demoUsage[0], -1, { now }), "assets/icons/usage.png");
    await png(engine, art.usageSvg(demoUsage[1], -1, { now }), "assets/states/usage.png");

    const board = normalizeUsage({
      rateLimits: {
        claude: { provider: "claude", status: "ok", session: { usedPercent: 42 } },
        codex: { provider: "codex", status: "ok", session: { usedPercent: 12 } },
        gemini: { provider: "gemini", status: "ok", session: { usedPercent: 64 } },
        cursor: { provider: "cursor", status: "ok", monthly: { usedPercent: 81 } },
      },
    }).filter((p) => p.status === "ok");
    await png(engine, art.usageBoardSvg(board), "assets/icons/usageboard.png");
    await png(engine, art.usageBoardSvg([]), "assets/states/usageboard.png");

    const sc = art.shortcutSvg({ glyph: "swap", label: "CHAT / TERM", keys: "Ctrl+Shift+F11" });
    await png(engine, sc, "assets/icons/shortcut.png");
    await png(engine, sc, "assets/states/shortcut.png");

    await png(engine, art.shortcutSvg({ glyph: "list", label: "WORKTREES", keys: "DIAL" }), "assets/icons/dial.png");
    await png(engine, art.dialSvg({ label: "Worktrees", glyph: "list", push: "Search everything" }), "assets/states/dial.png");

    await png(engine, art.agentSvg({ meta: agentMeta("opencode"), surface: "terminal" }), "assets/icons/agent.png");
    await png(engine, art.launchSvg(0), "assets/icons/launch.png");
    await png(engine, art.launchSvg(0), "assets/states/launch.png");
    await png(engine, art.agentSvg({ meta: agentMeta("claude"), surface: "" }), "assets/states/agent.png");

    // images used by the generated profiles for preset agent keys
    for (const [id, surface] of [["claude", "chat"], ["opencode", "terminal"]]) {
      await png(engine, art.agentSvg({ meta: agentMeta(id), surface }), `assets/presets/agent-${id}-${surface}.png`);
    }

    await writeCatalog();
  } finally {
    engine.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
