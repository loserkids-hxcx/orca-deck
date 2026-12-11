"use strict";

/** Picks the native keyboard bridge for the current OS. Same API on every platform. */
function createInputBridge({ pluginRoot, logger }) {
  if (process.platform === "darwin") {
    const { MacInputBridge } = require("./mac-input");
    return new MacInputBridge({ logger });
  }
  if (process.platform === "win32") {
    const { WinInputBridge } = require("./win-input");
    return new WinInputBridge({ pluginRoot, logger });
  }
  return {
    sendKeys: () => Promise.reject(new Error("Sistema não suportado")),
    sendSequence: () => Promise.reject(new Error("Sistema não suportado")),
    sendWheel: () => Promise.reject(new Error("Sistema não suportado")),
    stop() {},
  };
}

module.exports = { createInputBridge };
