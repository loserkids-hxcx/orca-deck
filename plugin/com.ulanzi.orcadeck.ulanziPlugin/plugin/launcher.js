"use strict";

/**
 * Start the Orca app (Windows / macOS) and tell whether it is running.
 * The deck then brings Orca to the front; a profile linked to Orca.exe / Orca.app ("App" field,
 * set by scripts/build-profiles.js) makes Ulanzi Studio switch to the Orca profile by itself.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, execFile } = require("node:child_process");

function candidates() {
  if (process.platform === "win32") {
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return [
      path.join(local, "Programs", "orca", "Orca.exe"),
      path.join(local, "Programs", "Orca", "Orca.exe"),
      path.join(process.env.ProgramFiles || "C:\\Program Files", "Orca", "Orca.exe"),
    ];
  }
  if (process.platform === "darwin") return ["/Applications/Orca.app", path.join(os.homedir(), "Applications", "Orca.app")];
  return [];
}

/** Path of the Orca app (custom path first), or null. */
function findOrca(custom = "") {
  const list = custom ? [custom, ...candidates()] : candidates();
  return list.find((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  }) || null;
}

/** Resolves true/false; never rejects. */
function isOrcaRunning() {
  return new Promise((resolve) => {
    if (process.platform === "win32") {
      execFile("tasklist", ["/FI", "IMAGENAME eq Orca.exe", "/NH"], { windowsHide: true, timeout: 5000 }, (err, out) => resolve(!err && /Orca\.exe/i.test(out || "")));
    } else if (process.platform === "darwin") {
      execFile("pgrep", ["-x", "Orca"], { timeout: 5000 }, (err) => resolve(!err));
    } else resolve(false);
  });
}

/** Start Orca detached. Throws "orca_not_found" when the app cannot be located. */
function launchOrca(custom = "") {
  const app = findOrca(custom);
  if (process.platform === "darwin") {
    const child = spawn("open", app ? ["-a", app] : ["-a", "Orca"], { detached: true, stdio: "ignore" });
    child.unref();
    return app || "Orca";
  }
  if (!app) {
    const err = new Error("Orca not found");
    err.code = "orca_not_found";
    throw err;
  }
  const child = spawn(app, [], { detached: true, stdio: "ignore", windowsHide: false, cwd: path.dirname(app) });
  child.unref();
  return app;
}

module.exports = { findOrca, isOrcaRunning, launchOrca };
