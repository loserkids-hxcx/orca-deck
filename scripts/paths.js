"use strict";

const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const PLUGIN_DIR_NAME = "com.ulanzi.orcadeck.ulanziPlugin";
const PLUGIN_ROOT = path.join(REPO_ROOT, "plugin", PLUGIN_DIR_NAME);
const DIST = path.join(REPO_ROOT, "dist");

module.exports = { REPO_ROOT, PLUGIN_DIR_NAME, PLUGIN_ROOT, DIST };
