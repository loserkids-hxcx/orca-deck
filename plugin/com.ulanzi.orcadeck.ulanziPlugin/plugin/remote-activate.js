"use strict";

/**
 * Moves the Orca desktop to a workspace of a paired server, with nothing on screen but the switch.
 *
 * `orca worktree activate` cannot do it: it never asks the server to move its clients. This sends
 * `navigation: "clients"` through the client shipped with Orca, so it runs on Orca's own Node
 * (ELECTRON_RUN_AS_NODE), which also keeps the pairing credentials inside Orca's code.
 *
 *   <Orca> remote-activate.js <resources dir> <user data dir> <environment id> <worktree id>
 *
 * Exit code 0 when the server accepted. Only an error code is printed.
 */

const path = require("node:path");

async function main([resources, userData, environmentId, worktreeId]) {
  const out = path.join(resources, "app.asar.unpacked", "out");
  // without this the client looks for a worker file that only exists inside app.asar
  require(path.join(out, "shared", "remote-runtime", "host-store", "runtime-environment-store-execution.js")).useInlineEnvironmentStoreForCli();
  const { RuntimeClient } = require(path.join(out, "cli", "runtime", "client.js"));
  const client = new RuntimeClient(userData, 6000, null, environmentId);
  await client.call("worktree.activate", { worktree: `id:${worktreeId}`, notifyClients: true, navigation: "clients" });
}

main(process.argv.slice(2)).then(
  () => process.exit(0),
  (err) => {
    process.stdout.write(String(err?.code || "error"));
    process.exit(1);
  }
);
