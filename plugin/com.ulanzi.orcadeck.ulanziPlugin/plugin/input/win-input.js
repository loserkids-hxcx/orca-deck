"use strict";

const path = require("node:path");
const { spawn } = require("node:child_process");

/**
 * Persistent low-latency Windows native keyboard/focus worker using user32.dll.
 * Avoids Ulanzi Studio 3.4.16 dropping `"cmd": "hotkey"` from JS plugins.
 */
class WinInputBridge {
  constructor({ pluginRoot, logger = () => {} }) {
    this.scriptPath = path.join(pluginRoot, "plugin", "input", "win-input.ps1");
    this.logger = logger;
    this.child = null;
    this.ready = false;
    this.queue = [];
    this.inflight = null;
    this.buffer = "";
  }

  _ensureProcess() {
    if (this.child && !this.child.killed) return;
    this.ready = false;
    this.buffer = "";
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", this.scriptPath],
      { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] }
    );
    this.child = child;

    child.stdout.on("data", (chunk) => {
      this.buffer += chunk.toString("utf8");
      const lines = this.buffer.split(/\r?\n/);
      this.buffer = lines.pop() || "";
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        if (line === "READY") {
          this.ready = true;
          this._pump();
          continue;
        }
        if (this.inflight) {
          const item = this.inflight;
          this.inflight = null;
          clearTimeout(item.timer);
          if (line.startsWith("ERR:")) item.reject(new Error(line.slice(4)));
          else item.resolve(true);
          this._pump();
        }
      }
    });

    child.stderr.on("data", (chunk) => {
      const msg = chunk.toString("utf8").trim();
      if (msg) this.logger("warn", `win-input stderr: ${msg}`);
    });

    child.on("close", (code) => {
      if (this.child === child) {
        this.child = null;
        this.ready = false;
      }
      if (this.inflight) {
        const item = this.inflight;
        this.inflight = null;
        clearTimeout(item.timer);
        item.reject(new Error(`win-input closed (${code})`));
      }
    });

    child.on("error", (err) => {
      this.logger("error", `win-input spawn error: ${err.message}`);
    });
  }

  _pump() {
    if (!this.ready || this.inflight || !this.queue.length || !this.child?.stdin?.writable) return;
    const item = this.queue.shift();
    this.inflight = item;
    item.timer = setTimeout(() => {
      if (this.inflight === item) {
        this.inflight = null;
        item.reject(new Error("win-input timeout"));
        this._pump();
      }
    }, item.timeoutMs || 3000);
    item.timer.unref();
    this.child.stdin.write(JSON.stringify(item.payload) + "\n");
  }

  sendKeys(keylist, focusTarget = "none") {
    return new Promise((resolve, reject) => {
      this._ensureProcess();
      this.queue.push({
        payload: { type: "keys", keylist: String(keylist || ""), focusTarget: String(focusTarget || "none") },
        resolve,
        reject,
        timer: null,
      });
      this._pump();
    });
  }

  sendWheel(delta, focusTarget = "none") {
    return new Promise((resolve, reject) => {
      this._ensureProcess();
      this.queue.push({
        payload: { type: "wheel", delta: Number(delta) || 0, focusTarget: String(focusTarget || "none") },
        resolve,
        reject,
        timer: null,
      });
      this._pump();
    });
  }

  /**
   * Runs a list of steps in one round-trip:
   * [{ op: "keys", value: "Ctrl+Shift+`" }, { op: "wait", value: 800 }, { op: "text", value: "opencode" }, { op: "keys", value: "Enter" }]
   */
  sendSequence(steps, focusTarget = "none") {
    const clean = (Array.isArray(steps) ? steps : [])
      .filter((s) => s && ["keys", "text", "wait", "wheel"].includes(s.op))
      .map((s) => ({ op: s.op, value: s.op === "wait" || s.op === "wheel" ? Number(s.value) || 0 : String(s.value ?? "") }));
    if (!clean.length) return Promise.resolve(true);
    const waitMs = clean.reduce((acc, s) => acc + (s.op === "wait" ? Math.min(10000, Math.max(0, s.value)) : 0), 0);
    const textMs = clean.reduce((acc, s) => acc + (s.op === "text" ? s.value.length * 6 : 0), 0);
    return new Promise((resolve, reject) => {
      this._ensureProcess();
      this.queue.push({
        payload: { type: "sequence", steps: clean, focusTarget: String(focusTarget || "none") },
        resolve,
        reject,
        timer: null,
        timeoutMs: 4000 + waitMs + textMs,
      });
      this._pump();
    });
  }

  stop() {
    if (this.child && !this.child.killed) {
      try { this.child.stdin.end(); } catch { /* ignore */ }
      try { this.child.kill(); } catch { /* ignore */ }
    }
    this.child = null;
  }
}

module.exports = { WinInputBridge };
