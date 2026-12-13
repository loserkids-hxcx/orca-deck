"use strict";

/**
 * Agents on paired Orca servers (for example a server deployed over SSH). They have their own
 * runtime, so the local `worktree.ps` only lists their host id as omitted. They are read through
 * the official `orca` CLI, which owns the pairing credentials and the tunnel.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { resolveUserDataPath } = require("./orca-client");

const POLL_MS = 3000;
const POLL_IDLE_MS = 6000;
const RETRY_MS = 15000;

function cliCandidates(platform = process.platform, env = process.env, home = os.homedir()) {
  if (platform === "win32") {
    const local = env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    const roots = [path.join(local, "Programs", "orca"), path.join(env.ProgramFiles || "C:\\Program Files", "Orca")];
    return roots.map((r) => path.join(r, "resources", "bin", "orca.exe"));
  }
  if (platform === "darwin") {
    return ["/Applications", path.join(home, "Applications")].map((r) => path.join(r, "Orca.app", "Contents", "Resources", "bin", "orca"));
  }
  return [];
}

/** Environment ids of the paired servers that a local `worktree.ps` result left out. */
function remoteHostIds(result) {
  const omitted = result?.hostScope?.omittedHostIds;
  if (!Array.isArray(omitted)) return [];
  return omitted
    .map((id) => /^runtime:([A-Za-z0-9-]+)$/.exec(String(id))?.[1])
    .filter(Boolean);
}

/** Runs `orca worktree ps` against one paired server and resolves its `result`. */
function runCli(environmentId) {
  const cli = cliCandidates().find((p) => fs.existsSync(p));
  if (!cli) return Promise.reject(Object.assign(new Error("Orca CLI not found"), { code: "cli_not_found" }));
  const args = ["worktree", "ps", "--environment", environmentId, "--limit", "200", "--agent-wait", "--json"];
  return new Promise((resolve, reject) => {
    execFile(cli, args, { windowsHide: true, timeout: 8000, maxBuffer: 8 * 1024 * 1024 }, (err, out) => {
      let frame = null;
      try {
        frame = JSON.parse(out);
      } catch {
        // handled below
      }
      if (frame?.ok) return resolve(frame.result);
      // never forward CLI output: it can carry prompts and paths
      const code = String(frame?.error?.code || (err?.killed ? "timeout" : "cli_error"));
      reject(Object.assign(new Error(`Orca server unreachable (${code})`), { code }));
    });
  });
}

/** Switches the desktop to a workspace of a paired server (see remote-activate.js). */
function activateOnServer(environmentId, worktreeId) {
  const cli = cliCandidates().find((p) => fs.existsSync(p));
  if (!cli) return Promise.reject(Object.assign(new Error("Orca CLI not found"), { code: "cli_not_found" }));
  const resources = path.dirname(path.dirname(cli));
  const app = process.platform === "darwin" ? path.join(resources, "..", "MacOS", "Orca") : path.join(resources, "..", "Orca.exe");
  const args = [path.join(__dirname, "remote-activate.js"), resources, resolveUserDataPath(), environmentId, worktreeId];
  return new Promise((resolve, reject) => {
    execFile(app, args, { windowsHide: true, timeout: 8000, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } }, (err, out) => {
      if (!err) return resolve(true);
      const code = String(out || "").trim().slice(0, 40) || (err.killed ? "timeout" : "helper_error");
      reject(Object.assign(new Error(`Could not move Orca to the server workspace (${code})`), { code }));
    });
  });
}

/** Polls the omitted servers, without ever delaying the local polling. Emits through `onChange`. */
class RemoteHosts {
  constructor({ run = runCli, logger = () => {}, onChange = () => {} } = {}) {
    this.run = run;
    this.logger = logger;
    this.onChange = onChange;
    this.ids = [];
    this.wanted = false;
    this._rows = new Map(); // environment id -> worktree rows
    this._timers = new Map();
    this._busy = new Set();
  }

  /** All remote worktree rows, tagged with the server they belong to. */
  rows() {
    return this.ids.flatMap((id) => this._rows.get(id) || []);
  }

  setHosts(ids) {
    const gone = this.ids.filter((id) => !ids.includes(id));
    const added = ids.filter((id) => !this.ids.includes(id));
    this.ids = [...ids];
    for (const id of gone) {
      clearTimeout(this._timers.get(id));
      this._rows.delete(id);
    }
    for (const id of added) this._schedule(id, 0);
  }

  setWanted(wanted) {
    if (wanted === this.wanted) return;
    this.wanted = wanted;
    for (const id of this.ids) {
      if (wanted) this._schedule(id, 0);
      else clearTimeout(this._timers.get(id));
    }
  }

  refreshSoon() {
    for (const id of this.ids) this._schedule(id, 150);
  }

  _schedule(id, ms) {
    clearTimeout(this._timers.get(id));
    if (!this.wanted || !this.ids.includes(id)) return;
    const timer = setTimeout(() => this.poll(id), ms);
    timer.unref?.();
    this._timers.set(id, timer);
  }

  async poll(id) {
    if (this._busy.has(id)) return;
    this._busy.add(id);
    let next = POLL_MS;
    try {
      const result = await this.run(id);
      const rows = (Array.isArray(result?.worktrees) ? result.worktrees : []).map((w) => ({ ...w, remoteHost: id }));
      if (!rows.some((w) => w.agents?.length)) next = POLL_IDLE_MS;
      if (this.ids.includes(id)) this._rows.set(id, rows);
    } catch (err) {
      this._rows.delete(id);
      this.logger("debug", `Orca remote: ${err.code || ""} ${err.message}`);
      next = RETRY_MS;
    } finally {
      this._busy.delete(id);
    }
    this.onChange();
    this._schedule(id, next);
  }

  stop() {
    this.setWanted(false);
  }
}

module.exports = { RemoteHosts, remoteHostIds, cliCandidates, runCli, activateOnServer };
