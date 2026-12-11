"use strict";

/**
 * macOS keyboard bridge using AppleScript / System Events (built into macOS, no dependencies).
 * Requires: System Settings -> Privacy & Security -> Accessibility -> enable "Ulanzi Studio".
 *
 * Printable characters use `keystroke "x"` (respects the active keyboard layout);
 * named keys use `key code N` (physical ANSI codes).
 */

const { execFile } = require("node:child_process");

const KEY_CODES = {
  ENTER: 36, RETURN: 36, TAB: 48, SPACE: 49, BACKSPACE: 51, DELETE: 117, DEL: 117, ESC: 53, ESCAPE: 53,
  LEFT: 123, RIGHT: 124, DOWN: 125, UP: 126, HOME: 115, END: 119, PAGEUP: 116, PAGEDOWN: 121,
  F1: 122, F2: 120, F3: 99, F4: 118, F5: 96, F6: 97, F7: 98, F8: 100, F9: 101, F10: 109, F11: 103, F12: 111,
  F13: 105, F14: 107, F15: 113, F16: 106, F17: 64, F18: 79, F19: 80, F20: 90,
};

const MODIFIERS = {
  CMD: "command down", COMMAND: "command down", META: "command down", WIN: "command down", SUPER: "command down",
  CTRL: "control down", CONTROL: "control down",
  ALT: "option down", OPTION: "option down",
  SHIFT: "shift down",
};

const ALIASES = { PLUS: "+", MINUS: "-", EQUAL: "=", BACKQUOTE: "`", GRAVE: "`", COMMA: ",", PERIOD: ".", SLASH: "/" };

function asString(text) {
  return `"${String(text).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** "Cmd+Shift+]" -> AppleScript statement. Exported for tests. */
function comboToAppleScript(combo) {
  let raw = String(combo || "").trim();
  if (!raw) return null;
  let parts;
  if (raw === "+") parts = ["PLUS"];
  else if (raw.endsWith("++")) parts = raw.slice(0, -2).split("+").concat(["PLUS"]);
  else parts = raw.split("+");
  parts = parts.map((p) => p.trim()).filter(Boolean);

  const mods = [];
  let key = null;
  for (const p of parts) {
    const up = p.toUpperCase();
    if (MODIFIERS[up]) {
      if (!mods.includes(MODIFIERS[up])) mods.push(MODIFIERS[up]);
    } else {
      if (key) throw new Error(`Combinação com mais de uma tecla: ${combo}`);
      key = p;
    }
  }
  if (!key) throw new Error(`Combinação sem tecla: ${combo}`);
  const using = mods.length ? ` using {${mods.join(", ")}}` : "";
  const up = key.toUpperCase();
  if (KEY_CODES[up] !== undefined) return `key code ${KEY_CODES[up]}${using}`;
  const ch = ALIASES[up] || (key.length === 1 ? key.toLowerCase() : null);
  if (!ch) throw new Error(`Tecla desconhecida: ${key}`);
  return `keystroke ${asString(ch)}${using}`;
}

function buildScript(steps, focusApp) {
  const lines = [];
  if (focusApp && focusApp !== "none") {
    lines.push(`if application ${asString(focusApp)} is running then`);
    lines.push(`  tell application ${asString(focusApp)} to activate`);
    lines.push(`  delay 0.12`);
    lines.push(`end if`);
  }
  lines.push(`tell application "System Events"`);
  for (const s of steps) {
    if (s.op === "keys") {
      const chords = String(s.value).trim().split(/\s+/).filter(Boolean);
      chords.forEach((c, i) => {
        if (i) lines.push("  delay 0.06");
        lines.push("  " + comboToAppleScript(c));
      });
    } else if (s.op === "text") {
      const text = String(s.value).replace(/[\r\n]+/g, " ");
      if (text) lines.push(`  keystroke ${asString(text)}`);
    } else if (s.op === "wait") {
      const ms = Math.max(0, Math.min(10000, Number(s.value) || 0));
      lines.push(`  delay ${(ms / 1000).toFixed(3)}`);
    }
  }
  lines.push(`end tell`);
  return lines.join("\n");
}

class MacInputBridge {
  constructor({ logger = () => {} } = {}) {
    this.logger = logger;
    this.chain = Promise.resolve();
  }

  _run(steps, focusApp, timeoutMs) {
    const script = buildScript(steps, focusApp);
    const job = () => new Promise((resolve, reject) => {
      execFile("/usr/bin/osascript", ["-e", script], { timeout: timeoutMs }, (err, _out, stderr) => {
        if (!err) return resolve(true);
        const msg = String(stderr || err.message || "");
        if (/not allowed|assistive|1002|-1719|-25211/i.test(msg)) {
          reject(new Error("Permita o Ulanzi Studio em Ajustes > Privacidade > Acessibilidade"));
        } else {
          reject(new Error(msg.trim().slice(0, 160) || "osascript falhou"));
        }
      });
    });
    const p = this.chain.then(job, job);
    this.chain = p.catch(() => {});
    return p;
  }

  sendKeys(keylist, focusApp = "none") {
    return this._run([{ op: "keys", value: keylist }], focusApp, 5000);
  }

  sendSequence(steps, focusApp = "none") {
    const clean = (Array.isArray(steps) ? steps : []).filter((s) => s && ["keys", "text", "wait"].includes(s.op));
    if (!clean.length) return Promise.resolve(true);
    const waitMs = clean.reduce((a, s) => a + (s.op === "wait" ? Number(s.value) || 0 : 0), 0);
    return this._run(clean, focusApp, 6000 + waitMs);
  }

  sendWheel() {
    return Promise.reject(new Error("Rolagem não suportada no macOS"));
  }

  stop() {}
}

module.exports = { MacInputBridge, comboToAppleScript, buildScript };
