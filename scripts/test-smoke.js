"use strict";

/**
 * Smoke tests — run with any Node >= 18 (Ulanzi Studio ships Node 20):
 *   node scripts/test-smoke.js          offline tests (fake Orca runtime)
 *   node scripts/test-smoke.js --live   also performs read-only calls against your running Orca
 */

const fs = require("node:fs");
const os = require("node:os");
const net = require("node:net");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { PLUGIN_ROOT } = require("./paths");

const P = (rel) => require(path.join(PLUGIN_ROOT, rel));
const state = P("plugin/orca-state");
const keymap = P("plugin/keymap");
const { comboToAppleScript, buildScript } = P("plugin/input/mac-input");
const { parseMacro } = P("plugin/actions");
const { OrcaClient, resolveUserDataPath } = P("plugin/orca-client");
const { InspectorBridge } = P("plugin/inspector-bridge");
const art = P("plugin/orca-art");
const { ArtEngine } = P("libs/core/art-engine");
const { OrcaService } = P("plugin/orca-service");
const { AGENTS, agentMeta } = P("plugin/agents");
const { RemoteHosts, remoteHostIds } = P("plugin/orca-remote");
const gifTools = P("plugin/gif-tools");
const { MascotPack, VariantRotator, mascotState, thinFrames } = P("plugin/mascots");
const { petSvgToGif, parsePetSvg, petTimeline } = P("plugin/pet-svg");
const seasons = P("plugin/seasons");
const deco = P("plugin/mascot-deco");
const { Prefs } = P("plugin/prefs");
const { WideScreen, findTargets } = P("plugin/wide-screen");

/** Tiny solid-color animated GIF for tests. */
function makeGif(w, h, colors) {
  const frames = colors.map(([r, g, b]) => {
    const rgba = new Uint8Array(w * h * 4);
    for (let i = 0; i < rgba.length; i += 4) { rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = 255; }
    return { rgba, delayCs: 5 };
  });
  return gifTools.encodeGif(frames, w, h);
}

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push([true, name]);
    console.log(`  ok   ${name}`);
  } catch (err) {
    results.push([false, name]);
    console.log(`  FAIL ${name}\n       ${err.stack || err}`);
  }
}

const FAKE_TOKEN = "f".repeat(16) + "0".repeat(16); // test-only value

async function main() {
  console.log("Orca Deck smoke tests");

  await test("agent phases: thinking / executing / needs / done", () => {
    assert.equal(state.agentPhase({ state: "working" }), "thinking");
    assert.equal(state.agentPhase({ state: "working", toolName: "Bash" }), "executing");
    assert.equal(state.agentPhase({ state: "blocked" }), "needs");
    assert.equal(state.agentPhase({ state: "waiting" }), "needs");
    assert.equal(state.agentPhase({ state: "done" }), "done");
  });

  await test("summarizeWorktrees: counts, priority and privacy", () => {
    const s = state.summarizeWorktrees({
      worktrees: [
        { worktreeId: "w1", displayName: "api", isActive: false, agents: [
          { state: "blocked", agentType: "codex", stateStartedAt: 10, prompt: "SECRET PROMPT" },
          { state: "working", agentType: "claude", toolName: "mcp__fs__read_file", updatedAt: 5 },
        ] },
        { worktreeId: "w2", displayName: "web", isActive: true, agents: [
          { state: "working", agentType: "claude", updatedAt: 9, lastAssistantMessage: "SECRET MSG" },
          { state: "done", agentType: "gemini" },
        ] },
        { worktreeId: "w3", isArchived: true, agents: [{ state: "blocked" }] },
      ],
    });
    assert.deepEqual([s.counts.needs, s.counts.executing, s.counts.thinking, s.counts.done, s.counts.total], [1, 1, 1, 1, 4]);
    assert.equal(s.primary.phase, "needs");
    assert.equal(s.primary.agentName, "Codex");
    assert.equal(s.activePrimary.workspace, "web");
    assert.equal(s.agents.find((a) => a.phase === "executing").tool, "read file");
    assert.ok(!JSON.stringify(s).includes("SECRET"), "prompts/messages must be dropped");
    const old = state.summarizeWorktrees({ worktrees: [{ worktreeId: "w", agents: [{ state: "done", agentType: "claude", stateStartedAt: 1000 }] }] }, { now: 1000 + 25000 });
    assert.equal(old.agents[0].phase, "idle", "done expires after 20 s");
    const fresh = state.summarizeWorktrees({ worktrees: [{ worktreeId: "w", agents: [{ state: "done", agentType: "claude", stateStartedAt: 1000 }] }] }, { now: 1000 + 5000 });
    assert.equal(fresh.agents[0].phase, "done");
    assert.equal(s.activeWorktreeId, "w2");
  });

  await test("launchAgent: agent.launch in the active worktree, surface + prompt", async () => {
    const calls = [];
    const client = {
      async call(method, params) {
        calls.push([method, params]);
        if (method === "worktree.ps") return { worktrees: [{ worktreeId: "a", isActive: false }, { worktreeId: "b::/x", isActive: true }] };
        return { ok: true };
      },
    };
    const svc = new OrcaService({ client });
    await svc.launchAgent({ agent: "opencode", surface: "terminal" });
    await svc.launchAgent({ agent: "claude", surface: "bogus", prompt: "  oi  ", delivery: "draft" });
    svc.stop();
    const launches = calls.filter((c) => c[0] === "agent.launch").map((c) => c[1]);
    assert.deepEqual(launches[0], { agent: "opencode", target: { kind: "existing", worktree: "id:b::/x" }, presentation: "focused", surface: "terminal" });
    assert.deepEqual(launches[1], { agent: "claude", target: { kind: "existing", worktree: "id:b::/x" }, presentation: "focused", prompt: { text: "oi", delivery: "draft" } });
    const none = new OrcaService({ client: { call: async () => ({ worktrees: [] }) } });
    await assert.rejects(none.launchAgent({ agent: "codex" }), (e) => e.code === "no_active_worktree");
    none.stop();
    assert.ok(AGENTS.length > 30 && agentMeta("opencode").logo === "opencode" && agentMeta("xyz").mono === "XY");
  });

  await test("paired servers: omitted hosts are read and merged; on-screen request comes first", async () => {
    const local = (active) => ({
      worktrees: [{ worktreeId: "l", displayName: "here", isActive: active, agents: [{ state: "blocked", agentType: "claude", stateStartedAt: 1 }] }],
      hostScope: { omittedHostIds: ["runtime:srv-1", "bogus"] },
    });
    const server = (ids) => ({ worktrees: ids.map((id) => ({ worktreeId: id, displayName: id, isActive: false, agents: [{ state: "waiting", agentType: "codex", stateStartedAt: 9 }] })) });
    assert.deepEqual(remoteHostIds(local(true)), ["srv-1"]);

    const run = async (active, remoteIds) => {
      const remote = new RemoteHosts({ run: async () => server(remoteIds) });
      const svc = new OrcaService({ client: { call: async () => local(active) }, remote });
      svc.wantAgents = remote.wanted = true;
      await svc.pollAgents();
      await remote.poll("srv-1");
      svc.stop();
      return svc.agents;
    };

    let s = await run(true, ["r1"]); // the local workspace is on screen
    assert.equal(s.counts.needs, 2);
    assert.deepEqual(s.needs.map((a) => [a.worktreeId, a.isActiveWorkspace]), [["l", true], ["r1", false]]);
    s = await run(false, ["r1"]); // desktop on the server: its only workspace is on screen
    assert.deepEqual(s.needs.map((a) => [a.worktreeId, a.isActiveWorkspace, a.remote]), [["r1", true, true], ["l", false, false]]);
    assert.equal(s.activeWorktreeId, "");
    s = await run(false, ["r1", "r2"]); // two candidates: none is assumed to be on screen
    assert.ok(s.needs.every((a) => !a.isActiveWorkspace));

    const down = new RemoteHosts({ run: async () => { throw new Error("tunnel down"); } });
    const svc = new OrcaService({ client: { call: async () => local(true) }, remote: down });
    svc.wantAgents = down.wanted = true;
    await svc.pollAgents();
    await down.poll("srv-1");
    svc.stop();
    assert.equal(svc.agents.online, true);
    assert.equal(svc.agents.counts.needs, 1);
  });

  await test("jump to a paired server: silent activation, Orca search only as a fallback, never approves", async () => {
    const { createAction, UUIDS } = P("plugin/actions");
    const sequences = [];
    let release;
    let broken = false;
    const moved = [];
    const app = {
      orca: {
        agents: { online: true, needs: [], counts: {}, agents: [] },
        refreshAgentsSoon() {},
        activateServerWorktree: async (host, id) => { if (broken) throw new Error("x"); moved.push([host, id]); },
      },
      sendSequence: (steps) => { sequences.push(steps); return new Promise((r) => { release = r; }); },
      focusOrca: async () => true,
      log() {}, toast() {},
    };
    const key = createAction(app, { uuid: UUIDS.needs, actionid: "j", key: "0_0", param: {} });
    const agent = { remote: true, isActiveWorkspace: false, repo: "my-project", workspace: "main", host: "srv", worktreeId: "w9" };
    await key.jumpTo(agent);
    assert.deepEqual(moved, [["srv", "w9"]]);
    assert.equal(sequences.length, 0);
    broken = true;
    const first = key.jumpTo(agent);
    await new Promise((r) => setImmediate(r));
    await key.jumpTo(agent);
    release(true);
    await first;
    assert.equal(sequences.length, 1);
    assert.deepEqual(sequences[0].filter((x) => x.op !== "wait").map((x) => x.value), [keymap.commandKeys("searchEverything"), "my-project", "Enter"]);
    await key.jumpTo({ ...agent, isActiveWorkspace: true });
    assert.equal(sequences.length, 1);
  });

  await test("normalizeUsage: all 13 providers, buckets, prepaid, not-connected", () => {
    const now = Date.now();
    const u = state.normalizeUsage({
      rateLimits: {
        claude: { provider: "claude", status: "ok", session: { usedPercent: 36, resetsAt: now + 3600e3 }, weekly: { usedPercent: 27 }, fableWeekly: null },
        antigravity: { provider: "antigravity", status: "ok", session: null, weekly: { usedPercent: 87, resetsAt: 5 },
          buckets: [{ name: "Gemini Models", usedPercent: 87, windowMinutes: 10080, resetsAt: 5 }] },
        deepseek: { provider: "deepseek", status: "ok", session: null, weekly: null, prepaidBalance: { available: true, entries: [{ currencyCode: "USD", total: 3 }] } },
        codex: { provider: "codex", status: "unavailable", session: null, weekly: null },
        claudeTarget: { runtime: "host" },
        inactiveClaudeAccounts: [{ email: "someone@example.com" }],
      },
    });
    assert.equal(u.length, 13);
    assert.deepEqual(u.map((p) => p.key), state.PROVIDERS.map((p) => p.key));
    const claude = u.find((p) => p.key === "claude");
    assert.deepEqual(claude.sections.map((s) => s.kind), ["session", "weekly"]);
    assert.equal(state.peakSection(claude).usedPercent, 36);
    const ag = u.find((p) => p.key === "antigravity");
    assert.equal(ag.sections.length, 1, "weekly rollup duplicating a bucket is dropped");
    assert.equal(u.find((p) => p.key === "deepseek").prepaid, "USD 3.00");
    const codex = u.find((p) => p.key === "codex");
    assert.equal(codex.status, "unavailable");
    assert.equal(codex.configured, false);
    assert.equal(u.find((p) => p.key === "muse").status, "unknown");
    assert.ok(!JSON.stringify(u).includes("@"), "account e-mails must never be in snapshots");
    assert.match(state.formatReset(claude.sections[0], now), /^(59|60)min$|^1h 00m$/);
  });

  await test("keymap: Mod resolves per OS and OS-specific bindings", () => {
    assert.equal(keymap.commandKeys("searchEverything", "win32"), "Ctrl+K");
    assert.equal(keymap.commandKeys("searchEverything", "darwin"), "Cmd+K");
    assert.equal(keymap.commandKeys("toggleChat", "win32"), "Ctrl+Shift+F11");
    assert.equal(keymap.commandKeys("toggleChat", "darwin"), "Cmd+Shift+J");
    assert.equal(keymap.commandKeys("splitRight", "darwin"), "Cmd+D");
    assert.equal(keymap.commandKeys("tab3", "win32"), "Alt+3");
    assert.equal(keymap.commandKeys("tab3", "darwin"), "Ctrl+3");
    assert.equal(keymap.commandKeys("newAgentTab", "win32"), null);
    assert.equal(keymap.displayKeys("Cmd+Shift+J", "darwin"), "⌘⇧J");
    const ids = new Set(keymap.COMMANDS.map((c) => c.id));
    assert.equal(ids.size, keymap.COMMANDS.length, "command ids are unique");
    for (const p of Object.values(keymap.DIAL_PRESETS)) for (const k of ["left", "right", "push"]) assert.ok(ids.has(p[k]), `dial preset refers to ${p[k]}`);
    assert.ok(keymap.commandsForPlatform("win32").length >= 60);
  });

  await test("mac-input: combos -> AppleScript", () => {
    assert.equal(comboToAppleScript("Cmd+Shift+J"), 'keystroke "j" using {command down, shift down}');
    assert.equal(comboToAppleScript("Cmd+Shift+]"), 'keystroke "]" using {command down, shift down}');
    assert.equal(comboToAppleScript("Enter"), "key code 36");
    assert.equal(comboToAppleScript("Shift+F7"), "key code 98 using {shift down}");
    assert.equal(comboToAppleScript("Cmd+Alt+Down"), "key code 125 using {command down, option down}");
    assert.equal(comboToAppleScript("Cmd+="), 'keystroke "=" using {command down}');
    assert.throws(() => comboToAppleScript("Cmd+Foo"));
    const script = buildScript([{ op: "text", value: 'say "hi" \\ ok' }], "Orca");
    assert.ok(script.includes('keystroke "say \\"hi\\" \\\\ ok"'), "text is AppleScript-escaped");
    assert.ok(script.includes('tell application "Orca" to activate'));
  });

  await test("parseMacro: keys / cmd / text / wait / enter / comments", () => {
    const steps = parseMacro("# comment\ncmd: newTerminal\nwait: 600\ntexto: npm test\nenter\nkeys: Ctrl+K Ctrl+S\nwait: 99999");
    assert.deepEqual(steps.map((s) => s.op), ["keys", "wait", "text", "keys", "keys", "wait"]);
    assert.equal(steps[0].value, keymap.commandKeys("newTerminal"));
    assert.equal(steps[5].value, 10000);
  });

  await test("resolveUserDataPath per platform", () => {
    assert.equal(resolveUserDataPath({ platform: "darwin", env: {}, home: "/h" }), path.join("/h", "Library", "Application Support", "orca"));
    assert.equal(resolveUserDataPath({ platform: "win32", env: { APPDATA: "X:\\AD" }, home: "/h" }), path.join("X:\\AD", "orca"));
    assert.equal(resolveUserDataPath({ platform: "linux", env: {}, home: "/h" }), path.join("/h", ".config", "orca"));
    assert.equal(resolveUserDataPath({ platform: "win32", env: { ORCA_USER_DATA_PATH: "/custom" } }), "/custom");
  });

  await test("OrcaClient against a fake runtime (auth, keepalive, errors)", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orca-deck-test-"));
    const endpoint = process.platform === "win32" ? `\\\\.\\pipe\\orca-deck-test-${process.pid}` : path.join(dir, "rt.sock");
    const seen = [];
    const server = net.createServer((sock) => {
      let buf = "";
      sock.on("data", (c) => {
        buf += c;
        const nl = buf.indexOf("\n");
        if (nl < 0) return;
        const req = JSON.parse(buf.slice(0, nl));
        seen.push(req);
        sock.write(JSON.stringify({ _keepalive: true }) + "\n");
        if (req.authToken !== FAKE_TOKEN) sock.write(JSON.stringify({ id: req.id, ok: false, error: { code: "unauthorized", message: "bad token" } }) + "\n");
        else if (req.method === "worktree.ps") sock.write(JSON.stringify({ id: req.id, ok: true, result: { worktrees: [] }, _meta: { runtimeId: "rt-1" } }) + "\n");
        else sock.write(JSON.stringify({ id: req.id, ok: false, error: { code: "method_not_found", message: "nope" } }) + "\n");
      });
    });
    await new Promise((r) => server.listen(endpoint, r));
    fs.writeFileSync(path.join(dir, "orca-runtime.json"), JSON.stringify({ runtimeId: "rt-1", pid: process.pid, authToken: FAKE_TOKEN, transports: [{ kind: process.platform === "win32" ? "named-pipe" : "unix", endpoint }] }));
    try {
      const client = new OrcaClient({ userDataPath: dir });
      const res = await client.call("worktree.ps", { limit: 1 });
      assert.deepEqual(res, { worktrees: [] });
      assert.equal(client.runtimeId, "rt-1");
      assert.equal(seen[0].authToken, FAKE_TOKEN);
      await assert.rejects(client.call("nope"), (e) => e.code === "method_not_found" && !String(e.message).includes(FAKE_TOKEN));
      const offline = new OrcaClient({ userDataPath: path.join(dir, "missing") });
      await assert.rejects(offline.call("worktree.ps"), (e) => e.code === "orca_not_running");
    } finally {
      server.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  await test("InspectorBridge requires its token", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "orca-deck-pi-"));
    fs.mkdirSync(path.join(root, "libs"));
    const bridge = new InspectorBridge({ pluginRoot: root, statusProvider: () => ({ type: "status", ok: 1 }), actionHandler: async () => "done" });
    await bridge.start();
    const get = (p) => new Promise((resolve) => http.get(`http://127.0.0.1:${bridge.port}${p}`, (res) => {
      let b = "";
      res.on("data", (c) => (b += c));
      res.on("end", () => resolve({ code: res.statusCode, body: b }));
    }));
    try {
      assert.equal((await get("/health")).code, 403);
      const ok = await get(`/health?token=${bridge.token}`);
      assert.equal(ok.code, 200);
      assert.ok(fs.readFileSync(path.join(root, "libs", "bridge-port.js"), "utf8").includes(String(bridge.port)));
    } finally {
      bridge.stop();
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await test("art: keys render 196x196, dials 126x140, animated GIF", async () => {
    const engine = new ArtEngine({ cacheDir: fs.mkdtempSync(path.join(os.tmpdir(), "orca-deck-art-")) });
    const size = (b64) => {
      const buf = Buffer.from(b64.split(",")[1], "base64");
      return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
    };
    try {
      const u = state.normalizeUsage(null);
      for (const svg of [
        art.statusSvg({ phase: "executing", tool: "Bash", agentName: "Claude" }, 3),
        art.needsSvg({ count: 2, first: { agentName: "Codex", workspace: "x" } }, 1),
        art.fleetSvg({ counts: { needs: 1 } }),
        art.usageSvg(u[0], -1),
        art.usageBoardSvg(u.slice(0, 4)),
        art.shortcutSvg({ glyph: "num:4", label: "WORKSPACE", keys: "Ctrl+4" }),
        ...[{ online: false }, { online: true, count: 0 }, { online: true, count: 3, first: { isActiveWorkspace: true } }].map((v) => art.needsMascotSvg(v, "data:image/png;base64," + gifTools.encodePng(new Uint8Array(4 * 4 * 4).fill(90), 4, 4).toString("base64"), 2)),
        art.statusMascotSvg({ phase: "executing", tool: "Bash", extra: 1 }, "data:image/png;base64," + gifTools.encodePng(new Uint8Array(186 * 186 * 4).fill(200), 186, 186).toString("base64")),
        ...["opencode", "claude", "gemini", "codex"].map((id) => art.agentSvg({ meta: agentMeta(id), surface: "terminal", busy: id === "codex" })),
      ]) assert.deepEqual(size(await engine.renderPngBase64(svg)), [196, 196]);
      assert.deepEqual(size(await engine.renderPngBase64(art.statusSvg({ phase: "needs" }, 0, { dial: true }))), [126, 140]);
      assert.deepEqual(size(await engine.renderPngBase64(art.dialSvg({ label: "Zoom" }))), [126, 140]);
      const gif = await engine.renderGifFile(art.frames((i) => art.statusSvg({ phase: "thinking" }, i), 4), { fileNameHint: "t" });
      assert.equal(fs.readFileSync(gif).subarray(0, 6).toString(), "GIF89a");
    } finally {
      engine.stop();
    }
  });

  await test("gif-tools: decode, cover resize, encode, png", () => {
    const g = makeGif(100, 40, [[255, 0, 0], [0, 0, 255]]);
    const d = gifTools.decodeFrames(g);
    assert.equal(d.frames.length, 2);
    const out = gifTools.convertGif(g, 46, 20);
    assert.deepEqual(gifTools.gifSize(out), { width: 46, height: 20 });
    const f2 = gifTools.decodeFrames(out).frames[1].rgba;
    assert.ok(f2[2] > 200 && f2[0] < 30, "second frame stays blue");
    const png = gifTools.encodePng(new Uint8Array(4 * 4 * 4).fill(255), 4, 4);
    assert.equal(png.readUInt32BE(16), 4);
  });

  await test("sound: every option maps to a file that ships with this OS", () => {
    const { SOUNDS, soundFile } = P("plugin/sound");
    if (process.platform !== "win32" && process.platform !== "darwin") return;
    for (const id of Object.keys(SOUNDS)) assert.ok(fs.existsSync(soundFile(id)), `${id}: ${soundFile(id)}`);
    assert.equal(soundFile("nope"), null);
  });

  await test("mascotState: phase + tool -> mascot activity", () => {
    assert.equal(mascotState("thinking"), "thinking");
    assert.equal(mascotState("executing", "Bash"), "running-commands");
    assert.equal(mascotState("executing", "read file"), "reading");
    assert.equal(mascotState("executing", "Edit"), "writing");
    assert.equal(mascotState("executing", "Grep"), "searching-code");
    assert.equal(mascotState("executing", "WebFetch"), "searching-web");
    assert.equal(mascotState("executing", "Task"), "directing-helpers");
    assert.equal(mascotState("executing", "weird tool"), "using-tool");
    assert.equal(mascotState("needs"), "waiting-for-you");
    assert.equal(mascotState("done"), "done");
    assert.equal(mascotState("idle"), "idle");
    assert.equal(mascotState("offline"), "asleep");
  });

  await test("pet SVG (claude-desktop-pet format) -> transparent GIF with CSS keyframe timing", () => {
    // two frames toggled by steps(1,end) keyframes over 2s: frame 0 for 0.5s, frame 1 for 1.5s
    const svg = `<svg viewBox="-20 -40 40 40" width="40" height="40" class="cm-root" data-state="t"><style>
.cm-root[data-state="t"] .cm-frame { opacity: 0; }
.cm-root[data-state="t"] .cm-frame-0 { animation: cm-t-0 calc(2s * var(--cm-tempo, 1)) steps(1, end) var(--cm-repeat, infinite) both; }
@keyframes cm-t-0 { 0% { opacity: 1; } 25% { opacity: 0; } 100% { opacity: 0; } }
.cm-root[data-state="t"] .cm-frame-1 { animation: cm-t-1 calc(2s * var(--cm-tempo, 1)) steps(1, end) var(--cm-repeat, infinite) both; }
@keyframes cm-t-1 { 0% { opacity: 0; } 25% { opacity: 1; } 100% { opacity: 1; } }
</style><g class="cm-frame cm-frame-0"><rect x="-20" y="-40" width="10" height="10" fill="var(--cm-color, #DD775B)"/></g>
<g class="cm-frame cm-frame-1"><rect x="0" y="-20" width="20" height="20" fill="#337FB7"/></g></svg>`;
    const tl = petTimeline(parsePetSvg(svg));
    assert.deepEqual(tl.map((s) => [s.ids.join(), Math.round(s.ms)]), [["0", 500], ["1", 1500]]);
    const r = petSvgToGif(svg);
    assert.equal(r.width, 80);
    assert.equal(r.height, 80);
    const d = gifTools.decodeFrames(r.gif);
    assert.equal(d.frames.length, 2);
    assert.deepEqual(d.frames.map((f) => f.delayCs), [50, 150]);
    const px = (f, x, y) => Array.from(d.frames[f].rgba.slice((y * 80 + x) * 4, (y * 80 + x) * 4 + 4));
    assert.equal(px(0, 5, 5)[3], 255); // orange square, top-left
    assert.ok(Math.abs(px(0, 5, 5)[0] - 0xdd) < 9);
    assert.equal(px(0, 60, 60)[3], 0); // transparent elsewhere
    assert.equal(px(1, 5, 5)[3], 0); // frame 0 hidden in step 2
    assert.ok(Math.abs(px(1, 60, 60)[2] - 0xb7) < 9); // blue square
  });

  await test("mascot variations: thinning keeps duration, rotator cycles and resets per state", () => {
    const frames = Array.from({ length: 70 }, () => ({ rgba: null, delayCs: 10 }));
    const thin = thinFrames(frames, 36);
    assert.equal(thin.length, 36);
    assert.equal(thin.reduce((a, f) => a + f.delayCs, 0), 700);
    const pack = {
      variants: (s) => (s === "idle" ? ["idle", "idle-breathe", "gag-dance"] : [s]),
      loopMs: (n) => (n === "gag-dance" ? 20000 : 4000),
    };
    const rot = new VariantRotator({ holdMs: 10000 });
    let r = rot.pick(pack, "idle", { now: 0 });
    assert.deepEqual(r, { name: "idle", until: 10000 });
    assert.equal(rot.pick(pack, "idle", { now: 5000 }).name, "idle");
    assert.equal(rot.pick(pack, "idle", { now: 10000 }).name, "idle-breathe");
    r = rot.pick(pack, "idle", { now: 20000 });
    assert.deepEqual(r, { name: "gag-dance", until: 40000 }); // long GIF plays a full loop
    assert.equal(rot.pick(pack, "idle", { now: 40000 }).name, "idle");
    r = rot.pick(pack, "thinking", { now: 41000 });
    assert.deepEqual(r, { name: "thinking", until: Infinity }); // single variation: no timer
    assert.equal(rot.pick(pack, "idle", { now: 42000 }).name, "idle"); // new state starts at its main one
    assert.equal(rot.pick(pack, "idle", { now: 99999, rotate: false }).name, "idle");
  });

  await test("seasons: holiday windows, Easter/Thanksgiving math, BR vs US dates", () => {
    const d = (y, m, day) => new Date(y, m - 1, day);
    const id = (date, region = "both") => seasons.activeSeason(date, region)?.id || null;
    // Easter Sundays (known dates)
    for (const [y, m, day] of [[2024, 3, 31], [2025, 4, 20], [2026, 4, 5], [2027, 3, 28], [2038, 4, 25]]) {
      assert.equal(seasons.easterSunday(y).getTime(), d(y, m, day).getTime(), `easter ${y}`);
    }
    // Thanksgiving = 4th Thursday of November
    assert.equal(seasons.nthWeekday(2026, 11, 4, 4).getDate(), 26);
    assert.equal(seasons.nthWeekday(2027, 11, 4, 4).getDate(), 25);
    assert.equal(id(d(2026, 12, 11)), "christmas");
    assert.equal(id(d(2026, 12, 26)), "christmas");
    assert.equal(id(d(2026, 12, 27)), "newyear");
    assert.equal(id(d(2027, 1, 2)), "newyear");
    assert.equal(id(d(2027, 1, 3)), null);
    assert.equal(id(d(2026, 4, 1)), "easter"); // week before Easter (Apr 5)
    assert.equal(id(d(2026, 4, 6)), "easter");
    assert.equal(id(d(2026, 4, 7)), null);
    assert.equal(id(d(2026, 3, 17)), "stpatrick");
    assert.equal(id(d(2026, 10, 31)), "halloween");
    // Valentine's: US Feb 14, Brazil Jun 12 (inside Festa Junina, which it overrides)
    assert.equal(id(d(2026, 2, 14), "us"), "valentine");
    assert.equal(id(d(2026, 2, 14), "br"), null);
    assert.equal(id(d(2026, 6, 12), "br"), "namorados");
    assert.equal(id(d(2026, 6, 12), "us"), null);
    assert.equal(id(d(2026, 6, 20), "br"), "junina");
    assert.equal(id(d(2026, 6, 20), "us"), null);
    assert.equal(id(d(2026, 11, 26), "us"), "thanksgiving");
    assert.equal(id(d(2026, 11, 23), "us"), "thanksgiving");
    assert.equal(id(d(2026, 11, 26), "br"), null);
    assert.equal(seasons.activeSeason(d(2026, 8, 1), "br", { force: "junina" }).id, "junina");
    assert.equal(seasons.detectRegion({ timeZone: "America/Sao_Paulo" }), "br");
    assert.equal(seasons.detectRegion({ timeZone: "America/Chicago" }), "us");
    assert.equal(seasons.detectRegion({ timeZone: "Europe/Lisbon", locale: "pt-BR" }), "br");
    assert.equal(seasons.detectRegion({ timeZone: "Europe/Berlin", locale: "de-DE" }), "both");
    for (const s of seasons.SEASONS) {
      for (const k of ["hat", "hold"]) if (s.deco[k]) assert.ok(deco.PROPS[s.deco[k]], `${s.id}: ${s.deco[k]}`);
      assert.ok(deco.FX[s.deco.fx], `${s.id}: fx ${s.deco.fx}`);
    }
  });

  await test("mascot deco: hat on the head, prop in the hand, canvas grows, fx retimed", () => {
    // fake mascot: orange 40x30 body with a wider "arm" row, on a 100x80 transparent canvas
    const W = 100, H = 80, rgba = new Uint8Array(W * H * 4);
    const put = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) rgba.set([221, 119, 91, 255], (y * W + x) * 4); };
    put(30, 40, 40, 30);
    put(20, 55, 60, 6);
    const info = deco.bodyInfo(rgba, W, H);
    assert.equal(info.top, 40);
    assert.equal(info.headW, 40);
    assert.equal(info.armX1, 79);
    const d = { width: W, height: H, frames: [{ rgba, delayCs: 50 }, { rgba, delayCs: 50 }] };
    const out = deco.decorate(d, { hat: "santaHat", hold: "stopSign", face: "whistle" });
    assert.ok(out.width * out.height > W * H && out.width >= W && out.height >= H, "canvas grew for the props");
    const red = out.frames[0].rgba;
    let hatPixels = 0;
    for (let i = 0; i < red.length; i += 4) if (red[i] === 215 && red[i + 1] === 38) hatPixels++;
    assert.ok(hatPixels > 50, "red hat/sign drawn");
    const fx = deco.decorate(d, { fx: "snow" });
    assert.ok(fx.frames.length >= 12, "retimed for particles");
    assert.equal(fx.frames.reduce((a, f) => a + f.delayCs, 0) >= 240, true);
    assert.equal(deco.mergeDeco({ hat: "santaHat", fx: "snow" }, null, "thinking-wizard-hat").hat, undefined);
    assert.equal(deco.mergeDeco({ hat: "bunnyEars", hold: "egg" }, { hold: "magnifier" }, "idle").hold, "magnifier");
    assert.equal(deco.mergeDeco(null, null, "idle"), null);
    assert.equal(deco.buttonMascot("stop").hold, "stopSign");
    assert.equal(deco.buttonMascot("search").hold, "magnifier");
    assert.equal(deco.buttonMascot("unknown-glyph").state, "idle");
    for (const b of Object.values(deco.BUTTON_MASCOTS)) for (const k of ["hold", "face"]) if (b[k]) assert.ok(deco.PROPS[b[k]], b[k]);
  });

  await test("prefs: seasonal off by default, validated, persisted", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "orca-deck-prefs-"));
    const p = new Prefs(tmp);
    assert.equal(p.get("seasonal"), false);
    assert.equal(p.get("seasonRegion"), "auto");
    assert.equal(p.set({ seasonal: true, seasonRegion: "br", bogus: 1 }), true);
    assert.equal(p.set({ seasonRegion: "mars" }), false);
    assert.equal(p.set({ seasonForce: "../../x" }), false);
    const again = new Prefs(tmp);
    assert.equal(again.get("seasonal"), true);
    assert.equal(again.get("seasonRegion"), "br");
    assert.equal(again.values.bogus, undefined);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  await test("wide screen: original background + activity mascot, restored afterwards", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "orca-deck-wide-"));
    const pageDir = path.join(tmp, "studio", "ProfilesV2", "p.ulanziProfile", "Profiles", "page1");
    fs.mkdirSync(path.join(pageDir, "Images"), { recursive: true });
    const bg = makeGif(46, 20, [[10, 10, 10]]);
    fs.writeFileSync(path.join(pageDir, "Images", "bg.gif"), bg);
    fs.writeFileSync(path.join(pageDir, "manifest.json"), JSON.stringify({ Controllers: [{ Type: "Keypad", Actions: {
      "0_0": { Action: "com.loserkids.deck.orca.status" },
      "3_2": { Action: "com.ulanzi.ulanzideck.smallwindow.window", ViewParam: [{ IconRel: "Images/bg.gif" }] },
    } }] }));
    const other = path.join(tmp, "studio", "ProfilesV2", "x.ulanziProfile", "Profiles", "p");
    fs.mkdirSync(other, { recursive: true });
    fs.writeFileSync(path.join(other, "manifest.json"), JSON.stringify({ Controllers: [{ Actions: { "3_2": { Action: "com.ulanzi.ulanzideck.smallwindow.window", ViewParam: [{ IconRel: "Images/z.gif" }] } } }] }));
    assert.equal(findTargets(path.join(tmp, "studio")).length, 1, "only pages with an Orca action");

    const data = path.join(tmp, "data");
    fs.mkdirSync(path.join(data, "mascot"), { recursive: true });
    for (const st of ["using-tool", "thinking", "done"]) fs.writeFileSync(path.join(data, "mascot", `${st}-fluid.gif`), makeGif(20, 18, [[255, 120, 0], [255, 140, 0]]));
    const lib = new MascotPack({ dataDir: data });
    assert.ok(lib.installed);
    assert.ok(lib.file("running-commands").endsWith("using-tool-fluid.gif"), "fallback chain");
    let t = 1000;
    const wide = new WideScreen({ mascots: lib, dataDir: data, root: path.join(tmp, "studio"), now: () => t });
    assert.equal(wide.enabled, false, "opt-in: off by default");
    wide.setEnabled(true);
    const file = path.join(pageDir, "Images", "bg.gif");
    const busy = { online: true, primary: { phase: "executing", agentType: "claude", tool: "Bash" } };
    const idle = { online: true, primary: null };
    wide.update(busy);
    assert.deepEqual(fs.readFileSync(file), bg, "waits before switching");
    t += 3500; wide.tick();
    assert.equal(wide.showing, "running-commands");
    assert.deepEqual(gifTools.gifSize(fs.readFileSync(file)), { width: 46, height: 20 }, "keeps the background size");
    const px = gifTools.decodeFrames(fs.readFileSync(file)).frames[0].rgba;
    const at = (x, y) => Array.from(px.subarray((y * 46 + x) * 4, (y * 46 + x) * 4 + 3));
    assert.ok(at(2, 2)[0] < 30, "background visible on the left");
    assert.ok(at(40, 17)[0] > 200, "mascot drawn bottom-right");
    wide.update({ online: true, primary: { phase: "thinking", agentType: "codex" } });
    wide.tick();
    assert.equal(wide.showing, "thinking", "activity changes switch immediately");
    wide.update(idle); t += 1000; wide.tick();
    assert.equal(wide.showing, "done", "just finished -> done mascot");
    t += 21000; wide.tick();
    assert.deepEqual(fs.readFileSync(file), bg, "back to the original");
    wide.update(busy); t += 3500; wide.tick();
    wide.restoreAll();
    assert.deepEqual(fs.readFileSync(file), bg, "restoreAll puts the original back");
    // user picks a new background in Studio -> becomes the new original
    const bg2 = makeGif(46, 20, [[0, 200, 0]]);
    fs.writeFileSync(file, bg2);
    wide.update(busy); t += 3500; wide._scannedAt = -Infinity; wide.tick();
    wide.restoreAll();
    assert.deepEqual(fs.readFileSync(file), bg2);
    assert.equal(new WideScreen({ mascots: lib, dataDir: data, root: path.join(tmp, "studio") }).enabled, true, "opt-in persists");
    wide.update(busy); t += 3500; wide.tick();
    assert.notDeepEqual(fs.readFileSync(file), bg2);
    const later = new WideScreen({ mascots: lib, dataDir: data, root: path.join(tmp, "studio"), now: () => t });
    later.state.optIn = false;
    later.tick();
    assert.deepEqual(fs.readFileSync(file), bg2, "feature off -> leftover mascot background restored at start");
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  await test("wide screen: seasonal background kept across restarts, restored when the holiday ends", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "orca-deck-season-"));
    const prof = path.join(tmp, "studio", "ProfilesV2", "p.ulanziProfile", "Profiles");
    const mk = (page, withOrca) => {
      const dir = path.join(prof, page);
      fs.mkdirSync(path.join(dir, "Images"), { recursive: true });
      fs.writeFileSync(path.join(dir, "Images", "bg.gif"), makeGif(46, 20, [[10, 10, 10], [12, 12, 12]]));
      fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({ Controllers: [{ Type: "Keypad", Actions: {
        ...(withOrca ? { "0_0": { Action: "com.loserkids.deck.orca.status" } } : {}),
        "3_2": { Action: "com.ulanzi.ulanzideck.smallwindow.window", ViewParam: [{ IconRel: "Images/bg.gif" }] },
      } }] }));
      return path.join(dir, "Images", "bg.gif");
    };
    const f1 = mk("page1", true);
    const f2 = mk("page2", false); // page added later, without Orca keys: same profile -> covered
    const orig = fs.readFileSync(f1);
    assert.equal(findTargets(path.join(tmp, "studio")).length, 2);
    const data = path.join(tmp, "data");
    let seasonal = { season: seasons.SEASON_BY_ID.christmas, mode: "overlay" };
    const make = () => new WideScreen({ mascots: new MascotPack({ dataDir: data }), dataDir: data, root: path.join(tmp, "studio"), seasonal: () => seasonal });
    const wide = make();
    assert.equal(wide.activity, false);
    assert.equal(wide.enabled, true, "seasonal background counts as enabled");
    wide.tick();
    for (const f of [f1, f2]) {
      assert.notDeepEqual(fs.readFileSync(f), orig, "seasonal background written");
      assert.deepEqual(gifTools.gifSize(fs.readFileSync(f)), { width: 46, height: 20 });
    }
    assert.ok(wide.showing.startsWith("season:christmas"));
    const seasonalBuf = fs.readFileSync(f1);
    wide.restoreAll({ keepSeasonal: true }); // plugin shutdown
    assert.deepEqual(fs.readFileSync(f1), seasonalBuf, "kept across restarts");
    seasonal = null; // holiday over
    const next = make();
    next.tick();
    assert.deepEqual(fs.readFileSync(f1), orig, "original back after the holiday");
    assert.deepEqual(fs.readFileSync(f2), orig);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  await test("approve / deny: Needs You tap=Enter, hold 1.5 s = option 2; Fleet turns into Deny (Esc)", async () => {
    const { createAction, UUIDS } = P("plugin/actions");
    const sent = [];
    const jumps = [];
    const agent = { agentName: "Claude", workspace: "w", isActiveWorkspace: true };
    const app = {
      orca: { agents: { online: true, needs: [agent], counts: { needs: 1 }, agents: [agent], primary: agent }, refreshAgentsSoon() {} },
      sendKeys: async (k) => { sent.push(k); return true; },
      focusOrca: async () => true,
      log() {}, toast() {},
    };
    const mk = (uuid, param = {}) => {
      const a = createAction(app, { uuid, actionid: uuid, key: "0_0", param });
      a.active = false; // no painting in this test
      a.jumpTo = async (x) => { jumps.push(x); return true; };
      return a;
    };
    const needs = mk(UUIDS.needs);
    assert.equal(needs.longPressMs, 1500);
    assert.equal(mk(UUIDS.needs, { holdSec: "3" }).longPressMs, 3000);
    assert.equal(mk(UUIDS.needs, { holdSec: "99" }).longPressMs, 5000);
    await needs.invoke();
    await needs.onLongPress();
    await mk(UUIDS.needs, { holdAction: "interrupt" }).onLongPress();
    const fleet = mk(UUIDS.fleet);
    assert.ok(fleet.denyView());
    await fleet.invoke();
    assert.deepEqual(sent, ["Enter", "2", "Esc", "Esc"]);
    assert.equal(mk(UUIDS.fleet, { deny: false }).denyView(), null);
    agent.isActiveWorkspace = false; // other workspace: both keys go to the agent first
    await needs.onLongPress();
    await fleet.invoke();
    assert.equal(jumps.length, 2);
    assert.equal(sent.length, 4);
  });

  await test("language: auto follows Studio (pt-PT -> pt, other -> en), keys, shortcuts and panel catalog in both languages", () => {
    const i18n = P("plugin/i18n");
    const art = P("plugin/orca-art");
    const km = P("plugin/keymap");
    const texts = (svg) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map((m) => m[1]).join("|");
    assert.equal(i18n.resolveLang("auto", "pt-PT"), "pt");
    assert.equal(i18n.resolveLang("auto", "pt_BR"), "pt");
    assert.equal(i18n.resolveLang("auto", "en"), "en");
    assert.equal(i18n.resolveLang("auto", "zh-CN"), "en");
    assert.equal(i18n.resolveLang("en", "pt-PT"), "en");
    assert.equal(i18n.resolveLang("pt", "en"), "pt");
    const view = { online: true, count: 1, first: { isActiveWorkspace: true } };
    i18n.withLang("en", () => {
      assert.match(texts(art.statusSvg({ online: true, phase: "thinking" })), /THINKING/);
      assert.match(texts(art.needsSvg(view)), /APPROVE/);
      assert.match(texts(art.denySvg(view)), /DENY/);
      assert.match(texts(art.fleetSvg({ online: true, counts: {} })), /FLEET/);
      assert.equal(km.cmdShort(km.COMMAND_BY_ID.splitRight), "SPLIT →");
      assert.equal(km.dialLabel("tabs"), "Tabs");
    });
    i18n.withLang("pt", () => {
      assert.match(texts(art.statusSvg({ online: true, phase: "thinking" })), /PENSANDO/);
      assert.match(texts(art.needsSvg(view)), /APROVAR/);
      assert.equal(km.cmdShort(km.COMMAND_BY_ID.splitRight), "DIVIDIR →");
    });
    // every command and dial preset has an English text
    for (const c of km.COMMANDS) assert.ok(km.EN[c.id], `no English text for ${c.id}`);
    for (const id of Object.keys(km.DIAL_PRESETS)) assert.ok(km.DIAL_EN[id], `no English text for dial ${id}`);
    // the generated panel catalog carries both languages
    const cat = fs.readFileSync(path.join(PLUGIN_ROOT, "property-inspector/catalog.js"), "utf8");
    assert.match(cat, /"labelEn": "Split right"/);
    assert.match(cat, /"label": "Dividir à direita"/);
    // prefs: lang defaults to auto, only auto/pt/en accepted
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "orca-deck-lang-"));
    const p = new Prefs(tmp);
    assert.equal(p.get("lang"), "auto");
    assert.equal(p.set({ lang: "fr" }), false);
    assert.equal(p.set({ lang: "en" }), true);
    assert.equal(new Prefs(tmp).get("lang"), "en");
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  if (process.argv.includes("--live")) {
    await test("LIVE: read-only calls to your running Orca", async () => {
      const client = new OrcaClient();
      const wt = await client.call("worktree.ps", { limit: 50, includeAgentWait: true });
      const s = state.summarizeWorktrees(wt);
      console.log(`       agents=${s.counts.total} needs=${s.counts.needs} executing=${s.counts.executing} thinking=${s.counts.thinking}`);
      const usage = state.normalizeUsage(await client.call("accounts.list", { refreshUsage: false }));
      console.log("       usage: " + usage.map((p) => `${p.name}=${p.status}${state.peakSection(p) ? ":" + Math.round(state.peakSection(p).usedPercent) + "%" : ""}`).join(", "));
    });
  }

  const failed = results.filter((r) => !r[0]).length;
  console.log(failed ? `\n${failed} test(s) FAILED` : `\nALL ${results.length} SMOKE TESTS PASSED`);
  process.exit(failed ? 1 : 0);
}

main();
