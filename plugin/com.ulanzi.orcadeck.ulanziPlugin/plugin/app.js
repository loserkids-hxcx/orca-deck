"use strict";

const path = require("node:path");
const { DeckApp } = require("../libs/core/ulanzi-app");
const { ArtEngine } = require("../libs/core/art-engine");
const { OrcaService } = require("./orca-service");
const { InspectorBridge } = require("./inspector-bridge");
const { createInputBridge } = require("./input");
const { createAction } = require("./actions");
const { commandsForPlatform, DIAL_PRESETS, platformKey } = require("./keymap");
const { PROVIDERS } = require("./orca-state");
const { AGENTS } = require("./agents");
const { MascotPack } = require("./mascots");
const { WideScreen } = require("./wide-screen");
const { playSound, SOUNDS } = require("./sound");
const { Prefs } = require("./prefs");
const { activeSeason, resolveRegion } = require("./seasons");

const PLUGIN_UUID = "com.loserkids.deck.orca";
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const ORCA_PROCESS = "Orca";

class OrcaDeckApp extends DeckApp {
  constructor() {
    super({
      pluginUuid: PLUGIN_UUID,
      pluginRoot: PLUGIN_ROOT,
      createAction: (app, event) => createAction(app, event),
    });
    this.art = new ArtEngine();
    this.input = createInputBridge({ pluginRoot: PLUGIN_ROOT, logger: (l, m) => this.log(l, m) });
    this.orca = new OrcaService({ logger: (l, m) => this.log(l, m) });
    this.mascots = new MascotPack({ logger: (l, m) => this.log(l, m) });
    this.prefs = new Prefs(this.mascots.dataDir);
    this.wide = new WideScreen({
      mascots: this.mascots,
      dataDir: this.mascots.dataDir,
      logger: (l, m) => this.log(l, m),
      seasonal: () => {
        const season = this.season();
        const mode = this.prefs.get("seasonWide");
        return season && mode !== "off" ? { season, mode } : null;
      },
    });
    this.orca.on("agents", (summary) => {
      this.wide.update(summary);
      this._broadcast("onAgents");
    });
    this.orca.on("usage", () => this._broadcast("onUsage"));
    this.bridge = new InspectorBridge({
      pluginRoot: PLUGIN_ROOT,
      logger: (l, m) => this.log(l, m),
      statusProvider: (actionid) => this.inspectorStatus(this.actions.get(actionid)),
      actionHandler: (body) => this.handleInspectorAction(body, this.actions.get(body.actionid)),
    });
  }

  async start() {
    try {
      await this.bridge.start();
    } catch (err) {
      this.log("warn", `Inspector bridge unavailable: ${err.message}`);
    }
    this.connect();
    this.refreshDemand();
    this.wide.tick();
    // repaint mascot keys when a holiday starts/ends (midnight)
    this._seasonId = this.season()?.id || "";
    this._seasonTimer = setInterval(() => this.checkSeason(), 10 * 60 * 1000);
    this._seasonTimer.unref?.();
  }

  /** Active seasonal theme (null when the option is off or no holiday today). */
  season(now = new Date()) {
    if (!this.prefs.get("seasonal")) return null;
    return activeSeason(now, this.prefs.get("seasonRegion"), { force: this.prefs.get("seasonForce") });
  }

  seasonDeco() {
    return this.season()?.deco || null;
  }

  checkSeason() {
    const id = this.season()?.id || "";
    this.wide.tick();
    if (id === this._seasonId) return;
    this._seasonId = id;
    this._broadcast("render");
  }

  _broadcast(method) {
    for (const action of this.actions.values()) {
      if (action.active && typeof action[method] === "function") this._safeCall(method, () => action[method]());
    }
  }

  /** Poll only the data that some visible key needs. */
  refreshDemand() {
    let agents = false;
    let usage = false;
    for (const a of this.actions.values()) {
      if (!a.active) continue;
      const w = a.wants?.() || {};
      agents = agents || Boolean(w.agents);
      usage = usage || Boolean(w.usage);
    }
    // the wide-screen background follows agents even while the Orca profile is not on screen
    this.orca.setDemand({ agents: agents || this.wide.activity, usage });
  }

  async sendKeys(keys, focus = "Orca") {
    try {
      await this.input.sendKeys(keys, focus);
      return true;
    } catch (err) {
      this.log("warn", `sendKeys(${keys}) failed: ${err.message}`);
      this.toast(`Orca Deck: ${err.message}`);
      return false;
    }
  }

  async sendSequence(steps, focus = "Orca") {
    try {
      await this.input.sendSequence(steps, focus);
      return true;
    } catch (err) {
      this.log("warn", `sendSequence failed: ${err.message}`);
      this.toast(`Orca Deck: ${err.message}`);
      return false;
    }
  }

  /** Alert sound, at most once every 8 s across all keys. */
  playAlert(id) {
    const now = Date.now();
    if (now - (this._lastAlertAt || 0) < 8000) return false;
    this._lastAlertAt = now;
    return playSound(id, (l, m) => this.log(l, m));
  }

  focusOrca() {
    return this.input.sendSequence([{ op: "wait", value: 0 }], ORCA_PROCESS).then(() => true, () => false);
  }

  inspectorStatus(action) {
    return {
      type: "status",
      platform: platformKey(),
      orca: {
        online: this.orca.agents.online,
        reason: this.orca.agents.reason || "",
        counts: this.orca.agents.counts,
        usageOnline: this.orca.usageStatus.online,
      },
      action: action ? action.inspectorStatus() : null,
      wide: this.wide.status(),
      prefs: { ...this.prefs.values, region: resolveRegion(this.prefs.get("seasonRegion")), season: this.season()?.name || "" },
      mascots: this.mascots.installed,
    };
  }

  async handleInspectorAction(body, action) {
    switch (body?.type) {
      case "catalog":
        return {
          commands: commandsForPlatform(),
          dialPresets: Object.entries(DIAL_PRESETS).map(([id, p]) => ({ id, label: p.label })),
          providers: PROVIDERS.map((p) => ({ key: p.key, name: p.name })),
          agents: AGENTS.map((a) => ({ id: a.id, name: a.name })),
        };
      case "test":
        if (action?.invoke) await action.invoke();
        return true;
      case "testSound":
        this._lastAlertAt = 0;
        return this.playAlert(String(body.sound || "chime"));
      case "setPrefs": {
        const patch = {};
        for (const k of ["seasonal", "seasonRegion", "seasonForce", "seasonWide"]) if (k in body) patch[k] = body[k];
        if (this.prefs.set(patch)) {
          this._seasonId = null;
          this.checkSeason();
        }
        return true;
      }
      case "refreshUsage":
        await this.orca.pollUsage();
        return true;
      default:
        return false;
    }
  }

  stop() {
    clearInterval(this._seasonTimer);
    this.wide.restoreAll({ keepSeasonal: true });
    this.orca.stop();
    this.input.stop();
    this.bridge.stop();
    this.art.stop();
  }
}

if (require.main === module) {
  const app = new OrcaDeckApp();
  app.start().catch((err) => {
    app.log("error", `Startup failed: ${err?.stack || err}`);
    process.exit(1);
  });
  const shutdown = () => {
    app.stop();
    process.exit(0);
  };
  process.once("SIGTERM", shutdown);
  process.once("exit", () => app.wide.restoreAll({ keepSeasonal: true }));
  process.once("SIGINT", shutdown);
}

module.exports = { OrcaDeckApp };
