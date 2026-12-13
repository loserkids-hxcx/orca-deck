"use strict";

const { EventEmitter } = require("node:events");
const { OrcaClient } = require("./orca-client");
const { RemoteHosts, remoteHostIds, activateOnServer } = require("./orca-remote");
const { summarizeWorktrees, offlineSummary, normalizeUsage, PROVIDER_BY_KEY } = require("./orca-state");

const AGENT_POLL_MS = 1200;
const AGENT_POLL_IDLE_MS = 4000;
const OFFLINE_POLL_MS = 5000;
const USAGE_POLL_MS = 30000;

/**
 * Polls the local Orca runtime (read-only methods) and emits compact snapshots:
 *  - "agents" -> summarizeWorktrees() result
 *  - "usage"  -> normalizeUsage() result
 * Polling only runs while at least one key needs that data.
 */
class OrcaService extends EventEmitter {
  constructor({ logger = () => {}, client = null, remote = null } = {}) {
    super();
    this.logger = logger;
    this.client = client || new OrcaClient({ logger });
    this.remote = remote || new RemoteHosts({ logger });
    this.remote.onChange = () => this._publish();
    this._localResult = null;
    this.agents = offlineSummary("starting");
    this.usage = normalizeUsage(null);
    this.usageStatus = { online: false, fetchedAt: 0, error: "" };
    this.wantAgents = false;
    this.wantUsage = false;
    this._agentTimer = null;
    this._usageTimer = null;
    this._agentSig = "";
    this._usageSig = "";
    this._lastError = "";
    this._stopped = false;
  }

  setDemand({ agents, usage }) {
    const startAgents = agents && !this.wantAgents;
    const startUsage = usage && !this.wantUsage;
    this.wantAgents = Boolean(agents);
    this.wantUsage = Boolean(usage);
    if (startAgents) this._scheduleAgents(0);
    if (startUsage) this._scheduleUsage(0);
    this.remote.setWanted(this.wantAgents);
    if (!this.wantAgents) clearTimeout(this._agentTimer);
    if (!this.wantUsage) clearTimeout(this._usageTimer);
  }

  _logOnce(level, msg) {
    if (msg === this._lastError) return;
    this._lastError = msg;
    this.logger(level, msg);
  }

  _scheduleAgents(ms) {
    clearTimeout(this._agentTimer);
    if (this._stopped || !this.wantAgents) return;
    this._agentTimer = setTimeout(() => this.pollAgents(), ms);
    this._agentTimer.unref?.();
  }

  _scheduleUsage(ms) {
    clearTimeout(this._usageTimer);
    if (this._stopped || !this.wantUsage) return;
    this._usageTimer = setTimeout(() => this.pollUsage(), ms);
    this._usageTimer.unref?.();
  }

  async pollAgents() {
    let next = AGENT_POLL_MS;
    try {
      const result = await this.client.call("worktree.ps", { limit: 200, includeAgentWait: true }, { timeoutMs: 6000 });
      this._localResult = result;
      this.remote.setHosts(remoteHostIds(result));
      this._publish();
      if (!this.agents.counts.total) next = AGENT_POLL_IDLE_MS;
      this._lastError = "";
    } catch (err) {
      this._localResult = null;
      this._setAgents(offlineSummary(err.code || "error"));
      this._logOnce("warn", `Orca agents: ${err.code || ""} ${err.message}`);
      next = OFFLINE_POLL_MS;
    }
    this._scheduleAgents(next);
  }

  /** Local workspaces plus the ones on paired servers, as one summary. */
  _publish() {
    if (!this._localResult) return;
    const local = this._localResult.worktrees || [];
    this._setAgents(summarizeWorktrees({ worktrees: [...local, ...this.remote.rows()] }));
  }

  _setAgents(summary) {
    const sig = JSON.stringify([summary.online, summary.reason, summary.counts, summary.agents.map((a) => [a.worktreeId, a.phase, a.tool, a.isActiveWorkspace])]);
    this.agents = summary;
    if (sig === this._agentSig) return;
    this._agentSig = sig;
    this.emit("agents", summary);
  }

  async pollUsage({ refreshProvider = "" } = {}) {
    const params = { refreshUsage: false, refreshStaleUsage: true };
    const meta = PROVIDER_BY_KEY[refreshProvider];
    if (meta?.refresh) params.refreshProvider = meta.refresh;
    try {
      const result = await this.client.call("accounts.list", params, { timeoutMs: refreshProvider ? 30000 : 15000 });
      this.usageStatus = { online: true, fetchedAt: Date.now(), error: "" };
      this._setUsage(normalizeUsage(result));
    } catch (err) {
      this.usageStatus = { online: false, fetchedAt: this.usageStatus.fetchedAt, error: err.code || "error" };
      this._logOnce("warn", `Orca usage: ${err.code || ""} ${err.message}`);
      this.emit("usage", this.usage);
    }
    this._scheduleUsage(this.usageStatus.online ? USAGE_POLL_MS : OFFLINE_POLL_MS);
  }

  _setUsage(list) {
    const sig = JSON.stringify(list.map((p) => [p.key, p.status, p.sections, p.prepaid, p.planType]));
    this.usage = list;
    if (sig === this._usageSig) return;
    this._usageSig = sig;
    this.emit("usage", list);
  }

  refreshAgentsSoon() {
    this._scheduleAgents(150);
    this.remote.refreshSoon();
  }

  /** Switch Orca to the given worktree (the same thing clicking it in the sidebar does). */
  async activateWorktree(worktreeId) {
    if (!worktreeId) return false;
    await this.client.call("worktree.activate", { worktree: `id:${worktreeId}` }, { timeoutMs: 5000 });
    this.refreshAgentsSoon();
    return true;
  }

  /** Same, for a workspace of a paired server. */
  async activateServerWorktree(environmentId, worktreeId) {
    await activateOnServer(environmentId, worktreeId);
    this.refreshAgentsSoon();
    return true;
  }

  /** Id of the worktree selected in Orca right now (fresh read, independent of polling). */
  async activeWorktreeId() {
    const result = await this.client.call("worktree.ps", { limit: 200 }, { timeoutMs: 6000 });
    return summarizeWorktrees(result).activeWorktreeId;
  }

  /**
   * Start a TUI agent in the active worktree via Orca's agent.launch RPC.
   * surface: "chat" | "terminal" | "" (Orca's default for that agent).
   */
  async launchAgent({ agent, surface = "", prompt = "", delivery = "submit" } = {}) {
    const worktreeId = await this.activeWorktreeId();
    if (!worktreeId) {
      const err = new Error("Nenhum workspace ativo no Orca");
      err.code = "no_active_worktree";
      throw err;
    }
    const params = { agent, target: { kind: "existing", worktree: `id:${worktreeId}` }, presentation: "focused" };
    if (surface === "chat" || surface === "terminal") params.surface = surface;
    const text = String(prompt || "").trim();
    if (text) params.prompt = { text, delivery: delivery === "draft" ? "draft" : "submit" };
    const result = await this.client.call("agent.launch", params, { timeoutMs: 45000 });
    this.refreshAgentsSoon();
    return result;
  }

  stop() {
    this._stopped = true;
    clearTimeout(this._agentTimer);
    clearTimeout(this._usageTimer);
    this.remote.stop();
  }
}

module.exports = { OrcaService };
