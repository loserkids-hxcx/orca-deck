"use strict";

/**
 * Minimal client for the local Orca runtime RPC (the same channel the `orca` CLI uses).
 *
 * Security model:
 *  - The auth token is read at runtime from the user's own `orca-runtime.json`
 *    (written by Orca in its userData folder, readable only by that OS user).
 *  - The token is kept in memory only. It is never logged, never written to disk,
 *    never sent anywhere except the local named pipe / unix socket Orca created.
 *  - Only the local transports (named pipe on Windows, unix socket on macOS/Linux) are used.
 */

const fs = require("node:fs");
const os = require("node:os");
const net = require("node:net");
const path = require("node:path");
const crypto = require("node:crypto");

const METADATA_FILE = "orca-runtime.json";
const DEFAULT_TIMEOUT_MS = 8000;
const MAX_FRAME_BYTES = 8 * 1024 * 1024;

class OrcaError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function resolveUserDataPath({ platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  if (env.ORCA_USER_DATA_PATH) return env.ORCA_USER_DATA_PATH;
  if (platform === "darwin") return path.join(home, "Library", "Application Support", "orca");
  if (platform === "win32") return path.join(env.APPDATA || path.join(home, "AppData", "Roaming"), "orca");
  return path.join(env.XDG_CONFIG_HOME || path.join(home, ".config"), "orca");
}

function pickTransport(metadata, platform = process.platform) {
  const list = Array.isArray(metadata?.transports) ? metadata.transports : [];
  const wanted = platform === "win32" ? ["named-pipe", "unix"] : ["unix", "named-pipe"];
  for (const kind of wanted) {
    const t = list.find((x) => x && x.kind === kind && typeof x.endpoint === "string" && x.endpoint);
    if (t) return t;
  }
  return null;
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return true; // unknown: let the connection decide
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}

class OrcaClient {
  constructor({ userDataPath = resolveUserDataPath(), logger = () => {}, maxConcurrent = 3 } = {}) {
    this.userDataPath = userDataPath;
    this.metadataPath = path.join(userDataPath, METADATA_FILE);
    this.logger = logger;
    this.maxConcurrent = maxConcurrent;
    this._meta = null;
    this._metaMtime = 0;
    this._active = 0;
    this._waiters = [];
    this.runtimeId = "";
  }

  /** Re-reads metadata only when the file changed (Orca rewrites it on every launch). */
  _loadMetadata() {
    let stat;
    try {
      stat = fs.statSync(this.metadataPath);
    } catch {
      this._meta = null;
      throw new OrcaError("orca_not_running", "Orca não está aberto (metadata ausente).");
    }
    if (!this._meta || stat.mtimeMs !== this._metaMtime) {
      let parsed;
      try {
        parsed = JSON.parse(fs.readFileSync(this.metadataPath, "utf8"));
      } catch {
        throw new OrcaError("orca_not_running", "Metadata do Orca ilegível.");
      }
      const transport = pickTransport(parsed);
      if (!transport || typeof parsed.authToken !== "string" || !parsed.authToken) {
        throw new OrcaError("orca_not_running", "Metadata do Orca incompleta.");
      }
      this._meta = {
        endpoint: transport.endpoint,
        authToken: parsed.authToken,
        runtimeId: String(parsed.runtimeId || ""),
        pid: Number(parsed.pid) || 0,
      };
      this._metaMtime = stat.mtimeMs;
    }
    if (!isPidAlive(this._meta.pid)) {
      throw new OrcaError("orca_not_running", "Orca não está em execução.");
    }
    return this._meta;
  }

  isAvailable() {
    try {
      this._loadMetadata();
      return true;
    } catch {
      return false;
    }
  }

  async _acquire() {
    if (this._active < this.maxConcurrent) {
      this._active++;
      return;
    }
    await new Promise((resolve) => this._waiters.push(resolve));
    this._active++;
  }

  _release() {
    this._active--;
    const next = this._waiters.shift();
    if (next) next();
  }

  async call(method, params = {}, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    const meta = this._loadMetadata();
    await this._acquire();
    try {
      return await this._request(meta, method, params, timeoutMs);
    } finally {
      this._release();
    }
  }

  _request(meta, method, params, timeoutMs) {
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      let buffer = "";
      let settled = false;
      const socket = net.createConnection(meta.endpoint);

      const finish = (err, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.removeAllListeners("data");
        socket.destroy();
        if (err) reject(err);
        else resolve(value);
      };

      const timer = setTimeout(() => finish(new OrcaError("timeout", `Orca RPC ${method} expirou.`)), timeoutMs);
      timer.unref?.();

      socket.setEncoding("utf8");
      socket.on("connect", () => {
        socket.write(JSON.stringify({ id, authToken: meta.authToken, method, params }) + "\n");
      });
      socket.on("data", (chunk) => {
        buffer += chunk;
        if (buffer.length > MAX_FRAME_BYTES) {
          finish(new OrcaError("too_large", "Resposta do Orca grande demais."));
          return;
        }
        let nl;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          let frame;
          try {
            frame = JSON.parse(line);
          } catch {
            continue;
          }
          if (frame._keepalive || frame.id !== id) continue;
          if (frame._meta?.runtimeId) this.runtimeId = frame._meta.runtimeId;
          if (frame.ok) {
            finish(null, frame.result);
          } else {
            const code = frame.error?.code || "rpc_error";
            const msg = String(frame.error?.message || "Erro do Orca").slice(0, 200);
            if (code === "unauthorized" || code === "forbidden") this._meta = null; // token rotated
            finish(new OrcaError(code, msg));
          }
          return;
        }
      });
      socket.on("error", (err) => {
        this._meta = null;
        const code = err.code === "ENOENT" || err.code === "ECONNREFUSED" ? "orca_not_running" : "transport_error";
        finish(new OrcaError(code, code === "orca_not_running" ? "Orca não está em execução." : `Falha de conexão (${err.code || "?"}).`));
      });
      socket.on("close", () => finish(new OrcaError("closed", "Conexão com o Orca encerrada.")));
    });
  }
}

module.exports = { OrcaClient, OrcaError, resolveUserDataPath, pickTransport, METADATA_FILE };
