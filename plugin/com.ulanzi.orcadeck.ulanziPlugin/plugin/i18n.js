"use strict";

/**
 * Plugin-wide language (one for every key, not per key).
 *   prefs.lang = "auto" (follow Ulanzi Studio: "pt-PT", "pt_BR"... -> pt, anything else -> en) | "pt" | "en"
 * Strings are written inline as L("Português", "English") so both texts sit side by side.
 */

const LANGS = ["pt", "en"];
let current = "pt";

/** "auto" follows the language Ulanzi Studio passes to the plugin (argv[2], e.g. "pt-PT"). */
function resolveLang(pref, studioLang = "") {
  if (LANGS.includes(pref)) return pref;
  return /^pt/i.test(String(studioLang || "")) ? "pt" : "en";
}

function setLang(lang) {
  current = LANGS.includes(lang) ? lang : "pt";
  return current;
}

function getLang() {
  return current;
}

/** Pick the text for the current language. */
function L(pt, en) {
  return current === "en" ? en : pt;
}

/** Run fn with a temporary language (scripts that render both languages). */
function withLang(lang, fn) {
  const prev = current;
  setLang(lang);
  try {
    return fn();
  } finally {
    current = prev;
  }
}

module.exports = { LANGS, resolveLang, setLang, getLang, L, withLang };
