"use strict";

/**
 * Short alert sounds played by the plugin process itself (the Ulanzi plugin protocol has no
 * sound API). Uses only sounds that ship with the OS:
 *   Windows: C:\Windows\Media\*.wav via System.Media.SoundPlayer
 *   macOS:   /System/Library/Sounds/*.aiff via afplay
 */

const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const SOUNDS = {
  chime: { label: "Sino", win: "Windows Notify System Generic.wav", mac: "Glass.aiff" },
  notify: { label: "Notificação", win: "Windows Notify Messaging.wav", mac: "Ping.aiff" },
  ding: { label: "Ding", win: "Windows Ding.wav", mac: "Tink.aiff" },
  nudge: { label: "Toque", win: "Windows Message Nudge.wav", mac: "Pop.aiff" },
  alert: { label: "Alerta", win: "Windows Exclamation.wav", mac: "Sosumi.aiff" },
  tada: { label: "Tada", win: "tada.wav", mac: "Hero.aiff" },
};

function soundFile(id) {
  const s = SOUNDS[id];
  if (!s) return null;
  if (process.platform === "win32") return path.join(process.env.SystemRoot || "C:\\Windows", "Media", s.win);
  if (process.platform === "darwin") return path.join("/System/Library/Sounds", s.mac);
  return null;
}

/** Fire-and-forget; resolves true when a player was started. */
function playSound(id, logger = () => {}) {
  const file = soundFile(id);
  if (!file || !fs.existsSync(file)) return false;
  let child;
  if (process.platform === "win32") {
    const ps = `(New-Object System.Media.SoundPlayer '${file.replace(/'/g, "''")}').PlaySync()`;
    child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], { windowsHide: true, stdio: "ignore" });
  } else {
    child = spawn("afplay", [file], { stdio: "ignore" });
  }
  child.on("error", (err) => logger("warn", `sound: ${err.message}`));
  child.unref();
  return true;
}

module.exports = { SOUNDS, soundFile, playSound };
