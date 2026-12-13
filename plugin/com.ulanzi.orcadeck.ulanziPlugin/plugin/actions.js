"use strict";

const { BaseAction } = require("../libs/core/ulanzi-app");
const art = require("./orca-art");
const { COMMAND_BY_ID, DIAL_PRESETS, commandKeys, displayKeys, cmdShort, cmdLabel, dialLabel } = require("./keymap");
const { L } = require("./i18n");
const { PROVIDER_BY_KEY, peakSection } = require("./orca-state");
const { agentMeta } = require("./agents");
const { mascotState, VariantRotator } = require("./mascots");
const { buttonMascot, mergeDeco, decoKey } = require("./mascot-deco");
const { isOrcaRunning, launchOrca } = require("./launcher");

const on = (v, dflt) => (v === undefined ? dflt : v !== false && v !== "false");

const NS = "com.loserkids.deck.orca";
const UUIDS = {
  status: `${NS}.status`,
  needs: `${NS}.needsyou`,
  fleet: `${NS}.fleet`,
  usage: `${NS}.usage`,
  board: `${NS}.usageboard`,
  shortcut: `${NS}.shortcut`,
  dial: `${NS}.dial`,
  agent: `${NS}.agent`,
  launch: `${NS}.launch`,
};

/** Parse a macro: one step per line — keys/text/wait/enter (pt aliases accepted). */
function parseMacro(src) {
  const steps = [];
  for (const raw of String(src || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    const m = /^(\w+)\s*[:=]?\s*(.*)$/.exec(line);
    if (!m) continue;
    const op = m[1].toLowerCase();
    const val = m[2];
    if (["keys", "key", "tecla", "atalho"].includes(op)) steps.push({ op: "keys", value: val });
    else if (["text", "texto", "digitar", "type"].includes(op)) steps.push({ op: "text", value: val });
    else if (["wait", "espera", "esperar", "delay"].includes(op)) steps.push({ op: "wait", value: Math.max(0, Math.min(10000, Number(val) || 0)) });
    else if (op === "enter") steps.push({ op: "keys", value: "Enter" });
    else if (op === "cmd" || op === "comando") {
      const keys = commandKeys(val.trim());
      if (keys) steps.push({ op: "keys", value: keys });
    }
  }
  return steps;
}

const hasUsageData = (p) => p.status === "ok" || ((p.status === "error" || p.status === "fetching") && ((p.sections || []).length > 0 || Boolean(p.prepaid)));
const clipLabel = (s, n = 13) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

class OrcaAction extends BaseAction {
  constructor(app, event) {
    super(app, event);
    this._renderSeq = 0;
  }

  get isDial() {
    return this.controller === "Encoder";
  }

  wants() {
    return { agents: false, usage: false };
  }

  onActivated() {
    this.app.refreshDemand();
    this.render();
  }

  setActive(active) {
    super.setActive(active);
    if (!this.active) this.app.refreshDemand();
  }

  destroy() {
    this.active = false;
    clearTimeout(this._flashTimer);
    clearTimeout(this._rotTimer);
    this.app.refreshDemand();
  }

  onSettings() {
    if (this._ready) this.render();
    this._ready = true;
  }

  async paint(svg) {
    const seq = ++this._renderSeq;
    const b64 = await this.app.art.renderPngBase64(svg);
    if (!this.active || seq !== this._renderSeq) return;
    if (this.isDial) this.app.setFeedback(this, { icon: { value: b64 } });
    else this.app.setDataIcon(this, b64);
  }

  async paintGif(frameList, hint) {
    const seq = ++this._renderSeq;
    const gifPath = await this.app.art.renderGifFile(frameList, { fileNameHint: hint });
    if (!this.active || seq !== this._renderSeq) return;
    this.app.setGifPathIcon(this, gifPath);
  }

  render() {}

  /**
   * Key-sized frames of the variation of a mascot state that is due now; schedules the
   * repaint that brings in the next variation ("mascotRotate" setting, on by default).
   */
  mascotVariant(state, { button = null, rotate = on(this.settings.mascotRotate, true) } = {}) {
    const m = this.app.mascots;
    this._rot ||= new VariantRotator();
    const r = this._rot.pick(m, state, { rotate });
    clearTimeout(this._rotTimer);
    if (r.until !== Infinity) this._rotTimer = setTimeout(() => this.render(), Math.max(1000, r.until - Date.now() + 50));
    // seasonal hat/effect (global option) + this key's own prop
    const deco = mergeDeco(this.app.seasonDeco?.() || null, button, r.name);
    const frames = m.keyFrames(r.name, 176, 136, 36, deco);
    if (!frames || !frames.length) return null;
    const tag = deco ? "-" + decoKey(deco).split(",").map((x) => (x === "-" ? "" : x)).join("_") : "";
    return { frames, name: r.name + tag };
  }

  stopRotation() {
    clearTimeout(this._rotTimer);
    if (this._rot) this._rot.state = null;
  }

  inspectorStatus() {
    return {};
  }

  async jumpTo(agent) {
    if (!agent) return this.app.focusOrca();
    if (agent.remote) return agent.isActiveWorkspace ? this.app.focusOrca() : this.serverJump(agent);
    try {
      if (!agent.isActiveWorkspace) await this.app.orca.activateWorktree(agent.worktreeId);
    } catch (err) {
      this.app.log("warn", `worktree.activate failed: ${err.code || ""} ${err.message}`);
    }
    return this.app.focusOrca();
  }

  /** Jump to a paired server's workspace: silently, or through Orca's search if that stops working. */
  async serverJump(agent) {
    try {
      await this.app.orca.activateServerWorktree(agent.host, agent.worktreeId);
      return this.app.focusOrca();
    } catch (err) {
      this.app.log("warn", `server jump failed: ${err.code || ""} ${err.message}`);
      return this.searchJump(agent);
    }
  }

  /**
   * Fallback: a paired server cannot move the desktop by itself (`orca worktree activate` changes nothing on screen), so
   * do what a person would: Orca's "Search everything", the project name, Enter. It never approves.
   */
  async searchJump(agent) {
    const keys = commandKeys("searchEverything");
    const name = agent.repo || agent.workspace;
    // a second tap while the palette is open would type into it again
    if (!keys || !name || this.app.jumping) return this.app.focusOrca();
    this.app.jumping = true;
    try {
      const ok = await this.app.sendSequence([
        { op: "keys", value: keys },
        { op: "wait", value: 800 },
        { op: "text", value: name },
        { op: "wait", value: 1000 },
        { op: "keys", value: "Enter" },
      ]);
      this.app.orca.refreshAgentsSoon();
      return ok;
    } finally {
      this.app.jumping = false;
    }
  }
}

/** Part of the GIF cache name: the key label depends on where the request is. */
function whereTag(agent) {
  return agent?.isActiveWorkspace ? "a" : agent?.remote ? "r" : "b";
}

// ---------------------------------------------------------------- 1. Agent status

class StatusAction extends OrcaAction {
  wants() {
    return { agents: true };
  }

  pick() {
    const s = this.app.orca.agents;
    if (!s.online) return { online: false };
    const scope = this.settings.scope || "all";
    const agent = scope === "active" ? s.activePrimary : s.primary;
    if (!agent) return { online: true, phase: "idle" };
    const pool = scope === "active" ? s.agents.filter((a) => a.isActiveWorkspace) : s.agents;
    return {
      online: true,
      phase: agent.phase,
      agentName: agent.agentName,
      tool: agent.tool,
      workspace: scope === "active" ? "" : agent.workspace,
      extra: Math.max(0, pool.filter((a) => a.phase !== "idle" && a.phase !== "done").length - 1),
      agent,
    };
  }

  onAgents() {
    this.render();
  }

  onSettings() {
    this.app.wide?.setEnabled(on(this.settings.wideGif, false));
    super.onSettings();
  }

  /** Mascot mode (default when a mascot pack is installed): the mascot of the current activity. */
  mascotFrames(view) {
    const s = this.settings.mascot;
    if (this.isDial || s === false || s === "false" || !this.app.mascots?.installed) return null;
    try {
      return this.mascotVariant(mascotState(view.online === false ? "offline" : view.phase || "idle", view.tool));
    } catch (err) {
      this.app.log("warn", `mascot frames: ${err.message}`);
      return null;
    }
  }

  render() {
    if (!this.active) return;
    const view = this.pick();
    const mascot = this.mascotFrames(view);
    if (mascot) {
      const list = mascot.frames.map((f) => ({ svg: art.statusMascotSvg(view, f.png), delayCs: f.delayCs }));
      return this.paintGif(list, `mascot-${view.phase || "offline"}-${mascot.name}`);
    }
    this.stopRotation();
    const animated = !this.isDial && (view.phase === "thinking" || view.phase === "executing" || view.phase === "needs");
    if (animated) {
      return this.paintGif(art.frames((i) => art.statusSvg(view, i), 12, view.phase === "needs" ? 10 : 8), `status-${view.phase}`);
    }
    return this.paint(art.statusSvg(view, 0, { dial: this.isDial }));
  }

  invoke() {
    return this.jumpTo(this.pick().agent);
  }

  onLongPress() {
    this.app.orca.refreshAgentsSoon();
    this.app.toast(L("Orca: status atualizado", "Orca: status refreshed"));
  }

  onDialDown() {
    return this.invoke();
  }

  onDialRotate(dir) {
    const keys = commandKeys(dir === "left" ? "worktreeUp" : "worktreeDown");
    if (keys) this.app.sendKeys(keys);
  }

  inspectorStatus() {
    const v = this.pick();
    return { phase: v.online === false ? "offline" : v.phase, agent: v.agentName || "", tool: v.tool || "", workspace: v.agent?.workspace || "" };
  }
}

// ---------------------------------------------------------------- 2. Needs you / approve

class NeedsYouAction extends OrcaAction {
  wants() {
    return { agents: true };
  }

  onAgents() {
    const v = this.view();
    // sound when a new request appears (not on startup, not when the count only goes down)
    if (this._lastCount != null && v.online && v.count > this._lastCount) {
      const snd = this.settings.sound === undefined ? "chime" : String(this.settings.sound || "none");
      if (snd !== "none") this.app.playAlert(snd);
    }
    this._lastCount = v.online ? v.count : this._lastCount;
    this.render();
  }

  view() {
    const s = this.app.orca.agents;
    return { online: s.online, count: s.needs.length, first: s.needs[0] || null };
  }

  /** Mascot per state: standby rotates waiting-for-you, walking, ...; alert = greeting. */
  mascotFrames(v) {
    const m = this.app.mascots;
    const opt = this.settings.mascot;
    if (!m?.installed || opt === false || opt === "false") return null;
    try {
      return this.mascotVariant(!v.online ? "asleep" : v.count > 0 ? "greeting" : "standby");
    } catch (err) {
      this.app.log("warn", `needs mascot: ${err.message}`);
      return null;
    }
  }

  render() {
    if (!this.active) return;
    const v = this.view();
    const mascot = this.mascotFrames(v);
    if (mascot) {
      const key = !v.online ? "off" : v.count ? `alert-${v.count}-${whereTag(v.first)}` : "standby";
      return this.paintGif(mascot.frames.map((fr, i) => ({ svg: art.needsMascotSvg(v, fr.png, i), delayCs: fr.delayCs })), `needs-mascot-${key}-${mascot.name}`);
    }
    this.stopRotation();
    if (v.online && v.count > 0) {
      return this.paintGif(art.frames((i) => art.needsSvg(v, i), 10, 10), `needs-${v.count}-${whereTag(v.first)}`);
    }
    return this.paint(art.needsSvg(v));
  }

  /** Hold time (s) for the hold action, 0.4–5, default 1.5 ("accept for this conversation"). */
  get longPressMs() {
    const s = Number(this.settings.holdSec);
    return Math.round((Number.isFinite(s) && s > 0 ? Math.min(5, Math.max(0.4, s)) : 1.5) * 1000);
  }

  async invoke() {
    const v = this.view();
    const mode = this.settings.tapAction || "smart";
    // states only (no prompts or names): enough to explain what a tap decided
    this.app.log("info", `approve tap: requests=${v.count} where=${v.first ? (v.first.remote ? "server" : "local") : "-"} onScreen=${Boolean(v.first?.isActiveWorkspace)}`);
    if (!v.count) {
      if (mode === "approve") return this.app.sendKeys("Enter");
      return this.app.focusOrca();
    }
    const first = v.first;
    if (mode === "goto" || (mode === "smart" && !first.isActiveWorkspace)) return this.jumpTo(first);
    const ok = await this.app.sendKeys("Enter");
    this.app.orca.refreshAgentsSoon();
    return ok;
  }

  onLongPress() {
    const hold = this.settings.holdAction || "session";
    if (hold === "none") return this.invoke();
    const v = this.view();
    if (hold === "goto") return this.jumpTo(v.first);
    if (hold === "session") {
      if (!v.count) return this.app.focusOrca();
      if (!v.first.isActiveWorkspace) return this.jumpTo(v.first);
      // "Yes, and don't ask again this session" is option 2 in Claude Code, Codex and Gemini CLI
      const keys = String(this.settings.sessionKeys || "2").trim() || "2";
      return this.app.sendKeys(keys).then(() => this.app.orca.refreshAgentsSoon());
    }
    return this.app.sendKeys("Esc").then(() => this.app.orca.refreshAgentsSoon());
  }

  inspectorStatus() {
    const v = this.view();
    return { count: v.count, first: v.first ? `${v.first.agentName} · ${v.first.workspace}` : "" };
  }
}

// ---------------------------------------------------------------- 3. Fleet

class FleetAction extends OrcaAction {
  wants() {
    return { agents: true };
  }

  onAgents() {
    this.render();
  }

  /** While an agent waits for you, the key becomes "Deny" (setting `deny`, on by default). */
  denyView() {
    const s = this.app.orca.agents;
    if (!on(this.settings.deny, true) || !s.online || !s.needs.length) return null;
    return { online: true, count: s.needs.length, first: s.needs[0] };
  }

  render() {
    if (!this.active) return;
    const s = this.app.orca.agents;
    const v = this.denyView();
    if (v) {
      const tag = `${v.count}-${whereTag(v.first)}`;
      if (this.app.mascots?.installed && on(this.settings.mascot, true)) {
        try {
          const b = buttonMascot("stop");
          const m = this.mascotVariant(b.state, { button: b, rotate: false });
          if (m) return this.paintGif(m.frames.map((fr, i) => ({ svg: art.denyMascotSvg(v, fr.png, i), delayCs: fr.delayCs })), `deny-mascot-${tag}-${m.name}`);
        } catch (err) {
          this.app.log("warn", `deny mascot: ${err.message}`);
        }
      }
      this.stopRotation();
      return this.paintGif(art.frames((i) => art.denySvg(v, i), 10, 10), `deny-${tag}`);
    }
    this.stopRotation();
    return this.paint(art.fleetSvg({ online: s.online, counts: s.counts }));
  }

  async invoke() {
    const s = this.app.orca.agents;
    const v = this.denyView();
    if (v) {
      if (!v.first.isActiveWorkspace) return this.jumpTo(v.first);
      const ok = await this.app.sendKeys("Esc");
      this.app.orca.refreshAgentsSoon();
      return ok;
    }
    return this.jumpTo(s.needs[0] || s.primary);
  }

  inspectorStatus() {
    return { counts: this.app.orca.agents.counts };
  }
}

// ---------------------------------------------------------------- 4. Usage (one provider)

class UsageAction extends OrcaAction {
  constructor(app, event) {
    super(app, event);
    this.sectionIndex = -1;
    this.autoIndex = 0;
  }

  wants() {
    return { usage: true };
  }

  onUsage() {
    this.render();
  }

  provider() {
    const list = this.app.orca.usage;
    const key = this.settings.provider || "auto";
    if (key !== "auto") return list.find((p) => p.key === key) || list[0];
    // a provider whose last refresh failed (e.g. rate-limited) still counts while it has data
    const connected = list.filter(hasUsageData);
    if (!connected.length) return list[0];
    return connected[this.autoIndex % connected.length];
  }

  render() {
    if (!this.active) return;
    const p = this.provider();
    if (this.sectionIndex >= (p.sections || []).length) this.sectionIndex = -1;
    const idx = this.sectionIndex >= 0 ? this.sectionIndex : this.settings.window === "first" ? 0 : -1;
    return this.paint(art.usageSvg(p, idx, { dial: this.isDial, online: this.app.orca.usageStatus.online }));
  }

  cycle(step = 1) {
    const p = this.provider();
    const n = (p.sections || []).length;
    if ((this.settings.provider || "auto") === "auto") {
      // auto: walk sections, then move to the next connected provider
      const cur = this.sectionIndex < 0 ? Math.max(0, p.sections.indexOf(peakSection(p))) : this.sectionIndex;
      const next = cur + step;
      if (n && next >= 0 && next < n) this.sectionIndex = next;
      else {
        this.autoIndex = Math.max(0, this.autoIndex + step);
        this.sectionIndex = -1;
      }
    } else if (n > 1) {
      const cur = this.sectionIndex < 0 ? Math.max(0, p.sections.indexOf(peakSection(p))) : this.sectionIndex;
      this.sectionIndex = (cur + step + n) % n;
    }
    this.render();
  }

  invoke() {
    this.cycle(1);
  }

  async onLongPress() {
    const p = this.provider();
    this.app.toast(L(`Atualizando uso: ${p.name}`, `Refreshing usage: ${p.name}`));
    await this.app.orca.pollUsage({ refreshProvider: p.key });
  }

  onDialRotate(dir) {
    this.cycle(dir === "left" ? -1 : 1);
  }

  onDialDown() {
    return this.onLongPress();
  }

  inspectorStatus() {
    const p = this.provider();
    const sec = peakSection(p);
    return { provider: p.name, status: p.status, peak: sec ? Math.round(sec.usedPercent) : null, sections: (p.sections || []).length, online: this.app.orca.usageStatus.online };
  }
}

// ---------------------------------------------------------------- 5. Usage board

class UsageBoardAction extends OrcaAction {
  constructor(app, event) {
    super(app, event);
    this.page = 0;
  }

  wants() {
    return { usage: true };
  }

  onUsage() {
    this.render();
  }

  list() {
    const all = this.app.orca.usage;
    if (this.settings.show === "all") return all;
    return all.filter((p) => p.status === "ok" || p.status === "error" || p.status === "fetching");
  }

  render() {
    if (!this.active) return;
    const list = this.list();
    const pages = Math.max(1, Math.ceil(list.length / 4));
    if (this.page >= pages) this.page = 0;
    return this.paint(art.usageBoardSvg(list.slice(this.page * 4, this.page * 4 + 4), { page: this.page, pages, online: this.app.orca.usageStatus.online }));
  }

  invoke() {
    this.page++;
    this.render();
  }

  async onLongPress() {
    this.app.toast(L("Atualizando uso dos provedores…", "Refreshing provider usage…"));
    await this.app.orca.pollUsage();
  }

  inspectorStatus() {
    return { connected: this.list().length, online: this.app.orca.usageStatus.online };
  }
}

// ---------------------------------------------------------------- 6. Shortcut / text / macro

class ShortcutAction extends OrcaAction {
  constructor(app, event) {
    super(app, event);
    this.flash = false;
  }

  resolved() {
    const mode = this.settings.mode || "command";
    const cmd = COMMAND_BY_ID[this.settings.command || "toggleChat"] || COMMAND_BY_ID.toggleChat;
    if (mode === "command") {
      const keys = commandKeys(cmd.id);
      return { mode, glyph: cmd.glyph, label: this.settings.label || cmdShort(cmd), keys, steps: keys ? [{ op: "keys", value: keys }] : [] };
    }
    if (mode === "keys") {
      const keys = String(this.settings.keys || "").trim();
      return { mode, glyph: "keyboard", label: this.settings.label || L("ATALHO", "SHORTCUT"), keys, steps: keys ? [{ op: "keys", value: keys }] : [] };
    }
    if (mode === "text") {
      const text = String(this.settings.text || "");
      const steps = text ? [{ op: "text", value: text }] : [];
      if (text && this.settings.submit !== false && this.settings.submit !== "false") steps.push({ op: "keys", value: "Enter" });
      return { mode, glyph: "text", label: this.settings.label || "PROMPT", keys: "", steps };
    }
    const steps = parseMacro(this.settings.macro);
    return { mode, glyph: "macro", label: this.settings.label || "MACRO", keys: steps.length ? L(`${steps.length} passos`, `${steps.length} steps`) : "", steps };
  }

  /** Optional button mascot (off by default; "mascot" setting): holds a prop matching the command. */
  mascotFrames(r) {
    if (this.isDial || !on(this.settings.mascot, false) || !this.app.mascots?.installed) return null;
    try {
      const b = buttonMascot(r.glyph);
      return this.mascotVariant(b.state, { button: b, rotate: false });
    } catch (err) {
      this.app.log("warn", `shortcut mascot: ${err.message}`);
      return null;
    }
  }

  render() {
    if (!this.active) return;
    const r = this.resolved();
    const mascot = this.mascotFrames(r);
    if (mascot) {
      const color = r.steps.length ? art.C.brand : art.C.dim;
      const label = clipLabel(r.label.toUpperCase());
      return this.paintGif(mascot.frames.map((f) => ({ svg: art.mascotKeySvg(f.png, { label, color }), delayCs: f.delayCs })), `shortcut-mascot-${mascot.name}`);
    }
    this.stopRotation();
    return this.paint(art.shortcutSvg({ glyph: r.glyph, label: r.label.toUpperCase(), keys: r.keys ? displayKeys(r.keys) : "", flash: this.flash, accent: r.steps.length ? art.C.brand : art.C.dim }));
  }

  async invoke() {
    const r = this.resolved();
    if (!r.steps.length) {
      this.app.toast(L("Orca Deck: atalho sem tecla para este sistema", "Orca Deck: no key binding on this system"));
      return false;
    }
    if (!on(this.settings.mascot, false)) {
      this.flash = true;
      this.render();
      clearTimeout(this._flashTimer);
      this._flashTimer = setTimeout(() => {
        this.flash = false;
        this.render();
      }, 220);
    }
    const focus = this.settings.focusOrca === false || this.settings.focusOrca === "false" ? "none" : "Orca";
    return r.steps.length === 1 && r.steps[0].op === "keys"
      ? this.app.sendKeys(r.steps[0].value, focus)
      : this.app.sendSequence(r.steps, focus);
  }

  inspectorStatus() {
    const r = this.resolved();
    return { keys: r.keys || "", display: r.keys ? displayKeys(r.keys) : "", steps: r.steps.length };
  }
}

// ---------------------------------------------------------------- 7. Dial

class DialAction extends OrcaAction {
  constructor(app, event) {
    super(app, event);
    this.lastDir = "";
  }

  bindings() {
    const preset = DIAL_PRESETS[this.settings.preset || "worktrees"];
    if (preset) {
      return {
        label: dialLabel(this.settings.preset || "worktrees", preset),
        glyph: preset.glyph,
        left: commandKeys(preset.left),
        right: commandKeys(preset.right),
        push: commandKeys(preset.push),
        pushLabel: cmdLabel(COMMAND_BY_ID[preset.push]),
      };
    }
    return {
      label: this.settings.label || L("Personalizado", "Custom"),
      glyph: "keyboard",
      left: String(this.settings.leftKeys || "").trim() || null,
      right: String(this.settings.rightKeys || "").trim() || null,
      push: String(this.settings.pushKeys || "").trim() || null,
      pushLabel: String(this.settings.pushKeys || ""),
    };
  }

  render() {
    if (!this.active) return;
    const b = this.bindings();
    const svg = art.dialSvg({ label: b.label, glyph: b.glyph, push: b.pushLabel, lastDir: this.lastDir });
    if (this.isDial) return this.paint(svg);
    return this.paint(art.shortcutSvg({ glyph: b.glyph, label: b.label.toUpperCase(), keys: b.push ? displayKeys(b.push) : "" }));
  }

  onDialRotate(dir) {
    const b = this.bindings();
    const keys = dir === "left" ? b.left : b.right;
    if (keys) this.app.sendKeys(keys);
    if (this.lastDir !== dir) {
      this.lastDir = dir;
      this.render();
    }
  }

  onDialDown() {
    const b = this.bindings();
    if (b.push) this.app.sendKeys(b.push);
  }

  invoke() {
    return this.onDialDown();
  }

  inspectorStatus() {
    const b = this.bindings();
    return { left: displayKeys(b.left), right: displayKeys(b.right), push: displayKeys(b.push) };
  }
}

// ---------------------------------------------------------------- 8. Open agent (agent.launch)

const LAUNCH_ERRORS = () => ({
  orca_not_running: L("Orca não está aberto", "Orca is not open"),
  no_active_worktree: L("nenhum workspace ativo", "no active workspace"),
  invalid_argument: L("agente/superfície não suportado", "agent/surface not supported"),
  timeout: L("Orca não respondeu", "Orca did not respond"),
});

class AgentAction extends OrcaAction {
  constructor(app, event) {
    super(app, event);
    this.flash = false;
    this.busy = false;
  }

  config() {
    const meta = agentMeta(this.settings.agent || "claude");
    const surface = ["chat", "terminal"].includes(this.settings.surface) ? this.settings.surface : "";
    return { meta, surface, label: String(this.settings.label || "").trim(), prompt: String(this.settings.prompt || ""), delivery: this.settings.delivery === "draft" ? "draft" : "submit" };
  }

  render() {
    if (!this.active) return;
    const c = this.config();
    return this.paint(art.agentSvg({ meta: c.meta, surface: c.surface, label: c.label, flash: this.flash, busy: this.busy }));
  }

  async launch(surfaceOverride) {
    if (this.busy) return false;
    const c = this.config();
    const surface = surfaceOverride || c.surface;
    this.busy = true;
    this.render();
    try {
      await this.app.orca.launchAgent({ agent: c.meta.id, surface, prompt: c.prompt, delivery: c.delivery });
      this.app.focusOrca();
      this.flash = true;
      return true;
    } catch (err) {
      const why = LAUNCH_ERRORS()[err.code] || err.message || L("falhou", "failed");
      this.app.log("warn", `agent.launch(${c.meta.id}, ${surface || "default"}) failed: ${err.code || ""} ${err.message}`);
      this.app.toast(L(`Orca: não abriu ${c.meta.name} (${why})`, `Orca: could not open ${c.meta.name} (${why})`));
      return false;
    } finally {
      this.busy = false;
      this.render();
      clearTimeout(this._flashTimer);
      this._flashTimer = setTimeout(() => {
        this.flash = false;
        this.render();
      }, 400);
    }
  }

  invoke() {
    return this.launch();
  }

  /** Hold opens the other surface (chat <-> terminal). */
  onLongPress() {
    const c = this.config();
    return this.launch(c.surface === "terminal" ? "chat" : "terminal");
  }

  inspectorStatus() {
    const c = this.config();
    return { agent: c.meta.name, surface: c.surface || "default", busy: this.busy };
  }
}

// ---------------------------------------------------------------- 9. Open Orca

/**
 * Starts Orca (or brings it to the front when it is already open). After a delay the deck focuses
 * the Orca window, so a profile linked to the Orca app makes Ulanzi Studio switch to it.
 */
class LaunchAction extends OrcaAction {
  constructor(app, event) {
    super(app, event);
    this.running = false;
    this.left = 0;
    this.total = 0;
    this.flash = false;
  }

  wants() {
    return { agents: false, usage: false };
  }

  onActivated() {
    super.onActivated();
    this.checkRunning();
    clearInterval(this._poll);
    this._poll = setInterval(() => this.checkRunning(), 15000);
    this._poll.unref?.();
  }

  destroy() {
    clearInterval(this._poll);
    clearInterval(this._countdown);
    clearTimeout(this._refocus);
    super.destroy();
  }

  async checkRunning() {
    if (!this.active || this.left > 0) return;
    const r = await isOrcaRunning();
    if (r !== this.running) {
      this.running = r;
      this.render();
    }
  }

  delaySec() {
    const n = Number(this.settings.delay);
    return Number.isFinite(n) ? Math.max(0, Math.min(60, Math.round(n))) : 4;
  }

  /** "mascot" style: the Claude mascot (rotating idles, seasonal outfits) with "ABRIR ORCA". */
  mascotFrames() {
    if (this.settings.style !== "mascot" || !this.app.mascots?.installed) return null;
    try {
      return this.mascotVariant(this.left > 0 ? "walking" : "idle");
    } catch (err) {
      this.app.log("warn", `launch mascot: ${err.message}`);
      return null;
    }
  }

  render() {
    if (!this.active) return;
    const busy = this.left > 0;
    const mascot = this.mascotFrames();
    if (mascot) {
      const label = busy ? L("ABRINDO…", "OPENING…") : L("ABRIR ORCA", "OPEN ORCA");
      const accent = busy || this.flash ? art.C.brand : null;
      return this.paintGif(mascot.frames.map((f) => ({ svg: art.mascotKeySvg(f.png, { label, color: art.C.brand, accent, glow: this.flash ? 0.6 : 0 }), delayCs: f.delayCs })), `launch-mascot-${busy ? "busy" : this.flash ? "flash" : "idle"}-${mascot.name}`);
    }
    this.stopRotation();
    if (busy) return this.paint(art.launchSvg(0, { state: "busy", left: this.left, total: this.total }));
    if (this.flash || on(this.settings.animate, true) === false) return this.paint(art.launchSvg(0, { flash: this.flash }));
    return this.paintGif(art.frames((i) => art.launchSvg(i), 12, 10), "launch-idle");
  }

  focus() {
    return this.app.focusOrca();
  }

  async invoke() {
    if (this.left > 0) return false;
    if (await isOrcaRunning()) {
      this.running = true;
      this.flash = true;
      this.render();
      clearTimeout(this._flashTimer);
      this._flashTimer = setTimeout(() => {
        this.flash = false;
        this.render();
      }, 400);
      return this.focus();
    }
    try {
      launchOrca(String(this.settings.path || "").trim());
    } catch (err) {
      this.app.toast(err.code === "orca_not_found" ? L("Orca não encontrado: informe o caminho no painel da tecla", "Orca not found: set its path in the key's panel") : L(`Não abriu o Orca: ${err.message}`, `Could not open Orca: ${err.message}`));
      return false;
    }
    this.total = this.left = this.delaySec();
    this.render();
    clearInterval(this._countdown);
    const done = () => {
      clearInterval(this._countdown);
      this.left = 0;
      this.running = true;
      this.focus();
      // Orca may still be drawing its first window: focus once more a bit later
      clearTimeout(this._refocus);
      this._refocus = setTimeout(() => this.focus(), 3000);
      this.render();
    };
    if (!this.total) return done();
    this._countdown = setInterval(() => {
      this.left -= 1;
      if (this.left <= 0) done();
      else this.render();
    }, 1000);
    return true;
  }

  onLongPress() {
    return this.focus();
  }

  inspectorStatus() {
    return { running: this.running, delay: this.delaySec() };
  }
}

const CLASSES = {
  [UUIDS.status]: StatusAction,
  [UUIDS.needs]: NeedsYouAction,
  [UUIDS.fleet]: FleetAction,
  [UUIDS.usage]: UsageAction,
  [UUIDS.board]: UsageBoardAction,
  [UUIDS.shortcut]: ShortcutAction,
  [UUIDS.dial]: DialAction,
  [UUIDS.agent]: AgentAction,
  [UUIDS.launch]: LaunchAction,
};

function createAction(app, event) {
  const Cls = CLASSES[event.uuid];
  return Cls ? new Cls(app, event) : null;
}

module.exports = { createAction, parseMacro, UUIDS, PROVIDER_BY_KEY };
