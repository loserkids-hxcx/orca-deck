"use strict";

/**
 * Validates the plugin package (manifest rules of Ulanzi protocol V3.1, assets, PI refs)
 * and scans every publishable file for secrets / personal data before a commit or release.
 */

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { REPO_ROOT, PLUGIN_ROOT } = require("./paths");

const manifest = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, "manifest.json"), "utf8"));

function pngSize(file) {
  const buf = fs.readFileSync(file);
  assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `Not a PNG: ${file}`);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function exists(rel) {
  const full = path.join(PLUGIN_ROOT, rel);
  assert.ok(fs.existsSync(full), `Missing referenced file: ${rel}`);
  return full;
}

// ---- 1. manifest -----------------------------------------------------------
assert.ok(path.basename(PLUGIN_ROOT).endsWith(".ulanziPlugin"), "Folder must end with .ulanziPlugin");
assert.equal(manifest.UUID.split(".").length, 4, "Main UUID must have exactly 4 segments");
assert.equal(manifest.Type, "JavaScript");
exists(manifest.CodePath);
const platforms = (manifest.OS || []).map((o) => o.Platform);
assert.ok(platforms.includes("windows") && platforms.includes("mac"), "OS must list windows and mac");
for (const f of ["Icon", "CategoryIcon"]) assert.deepEqual(pngSize(exists(manifest[f])), { width: 196, height: 196 }, `${f} must be 196x196`);

const seen = new Set();
for (const a of manifest.Actions) {
  assert.ok(!seen.has(a.UUID), `Duplicate action UUID ${a.UUID}`);
  seen.add(a.UUID);
  assert.ok(a.UUID.startsWith(`${manifest.UUID}.`) && a.UUID.split(".").length >= 5, `Bad action UUID ${a.UUID}`);
  assert.ok(Array.isArray(a.States) && a.States.length >= 1 && a.States.length <= 2, `${a.UUID}: 1-2 States`);
  assert.deepEqual(pngSize(exists(a.Icon)), { width: 196, height: 196 }, `${a.Icon} must be 196x196`);
  for (const st of a.States) exists(st.Image);
  if (a.PropertyInspectorPath) {
    const pi = exists(a.PropertyInspectorPath);
    const html = fs.readFileSync(pi, "utf8");
    for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (/^https?:\/\//.test(m[1])) throw new Error(`Remote asset not allowed in PI: ${m[1]}`);
      assert.ok(fs.existsSync(path.join(path.dirname(pi), m[1])), `Broken PI ref "${m[1]}" in ${a.PropertyInspectorPath}`);
    }
  }
  if (a.Controllers.includes("Encoder")) {
    assert.ok(a.Encoder?.layout, `Encoder layout required on ${a.UUID}`);
    assert.deepEqual(a.Devices, ["D200", "D200H", "D200X"], `${a.UUID}: Encoder actions need D200/D200H/D200X for dial drag-and-drop`);
    const layout = JSON.parse(fs.readFileSync(exists(a.Encoder.layout), "utf8"));
    assert.deepEqual(layout.items?.[0]?.rect, [0, 0, 126, 140], "D200X dial rect must be [0,0,126,140]");
    if (layout.items[0].value) exists(layout.items[0].value);
  }
}
for (const loc of ["en.json", "pt_PT.json"]) {
  const j = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, loc), "utf8"));
  assert.equal(j.Actions.length, manifest.Actions.length, `${loc} Actions length mismatch`);
}
assert.deepEqual(pngSize(exists("assets/states/dial.png")), { width: 126, height: 140 }, "dial.png must be 126x140");

// ---- 2. secrets / personal data scan --------------------------------------
const IGNORE_DIRS = new Set([".git", "node_modules", "dist", "refs"]);
const IGNORE_FILES = new Set(["bridge-port.js", "debug.log"]);
const TEXT_EXT = new Set([".js", ".json", ".html", ".css", ".md", ".ps1", ".sh", ".txt", ".yml", ".yaml", ".cjs", ".mjs", ""]);
const RULES = [
  { re: /authToken"\s*:\s*"[0-9a-f]{16,}"/i, why: "Orca auth token value" },
  { re: /\b[0-9a-f]{48}\b/i, why: "48-hex token (Orca runtime auth token format)" },
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, why: "private key" },
  { re: /\b(sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{30,}|xox[abp]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16})\b/, why: "API key" },
  { re: /[A-Za-z0-9._%+-]+@(gmail|hotmail|outlook|yahoo|icloud)\.com/i, why: "personal e-mail" },
  { re: /[A-Za-z]:\\\\?Users\\\\?(?!<|%|\$|USERNAME|Public)[A-Za-z0-9._-]+/i, why: "absolute user path" },
  { re: /\/Users\/(?!<|\$|Shared)[a-z0-9._-]+\//i, why: "absolute macOS user path" },
  { re: /\b(?:\d{1,3}\.){3}\d{1,3}\b(?<!127\.0\.0\.1)(?<!0\.0\.0\.0)/, why: "IP address" },
];

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!IGNORE_DIRS.has(e.name)) yield* walk(path.join(dir, e.name));
    } else if (!IGNORE_FILES.has(e.name)) {
      yield path.join(dir, e.name);
    }
  }
}

const problems = [];
for (const file of walk(REPO_ROOT)) {
  const rel = path.relative(REPO_ROOT, file);
  if (rel.includes(`vendor${path.sep}`)) continue;
  if (path.basename(file) === "orca-runtime.json") problems.push(`${rel}: Orca runtime metadata must never be committed`);
  if (!TEXT_EXT.has(path.extname(file).toLowerCase())) continue;
  const text = fs.readFileSync(file, "utf8");
  text.split(/\r?\n/).forEach((line, i) => {
    if (/secret-scan:\s*allow/.test(line)) return;
    for (const r of RULES) if (r.re.test(line)) problems.push(`${rel}:${i + 1}: ${r.why}`);
  });
}
if (problems.length) {
  console.error("Secret / personal data scan FAILED:\n  " + problems.join("\n  "));
  process.exit(1);
}

console.log(`Validation PASSED: ${manifest.Name} ${manifest.Version} (${manifest.UUID}), ${manifest.Actions.length} actions, secret scan clean.`);
