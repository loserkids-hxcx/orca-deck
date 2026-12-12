"use strict";

/**
 * Seasonal mascots: which holiday is "on" for a given date and region, and how the mascot is
 * dressed for it (hat / held prop / particle effect from plugin/mascot-deco.js).
 *
 * Regions: "br" (Brasil), "us" (EUA), "both", or "auto" (time zone, then locale).
 * Windows are inclusive, in local time. The first match in SEASONS wins.
 */

const DAY = 86400000;

/** Easter Sunday (Gregorian, anonymous algorithm / Meeus). Returns a local Date at 00:00. */
function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/** n-th weekday (0 = Sunday) of a month (1-12), local Date at 00:00. */
function nthWeekday(year, month, weekday, n) {
  const first = new Date(year, month - 1, 1);
  const offset = (weekday - first.getDay() + 7) % 7;
  return new Date(year, month - 1, 1 + offset + (n - 1) * 7);
}

const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** Whole days from `from` to `to` (DST-safe). */
const daysBetween = (from, to) => Math.round((midnight(to) - midnight(from)) / DAY);
const md = (d) => (d.getMonth() + 1) * 100 + d.getDate();
const inMonthDay = (d, start, end) => (start <= end ? md(d) >= start && md(d) <= end : md(d) >= start || md(d) <= end);
const near = (d, anchor, before, after) => {
  const n = daysBetween(anchor, d);
  return n >= -before && n <= after;
};

const SEASONS = [
  { id: "newyear", name: "Réveillon", nameEn: "New Year", region: "all", when: (d) => inMonthDay(d, 1227, 102), deco: { hat: "partyHat", fx: "fireworks" } },
  { id: "christmas", name: "Natal", nameEn: "Christmas", region: "all", when: (d) => inMonthDay(d, 1201, 1226), deco: { hat: "santaHat", fx: "snow" } },
  { id: "valentine", name: "Valentine's Day", region: "us", when: (d) => inMonthDay(d, 212, 214), deco: { hat: "heartBand", fx: "hearts" } },
  { id: "stpatrick", name: "St. Patrick's Day", region: "all", when: (d) => inMonthDay(d, 315, 317), deco: { hat: "leprechaunHat", fx: "shamrocks" } },
  { id: "easter", name: "Páscoa", nameEn: "Easter", region: "all", when: (d) => near(d, easterSunday(d.getFullYear()), 7, 1), deco: { hat: "bunnyEars", hold: "egg", fx: "pastel" } },
  { id: "namorados", name: "Dia dos Namorados", nameEn: "Brazilian Valentine's Day", region: "br", when: (d) => inMonthDay(d, 610, 612), deco: { hat: "heartBand", fx: "hearts" } },
  { id: "junina", name: "Festa Junina", nameEn: "Festa Junina (June festival)", region: "br", when: (d) => inMonthDay(d, 601, 630), deco: { hat: "strawHat", fx: "bunting" } },
  { id: "halloween", name: "Halloween", region: "all", when: (d) => inMonthDay(d, 1025, 1031), deco: { hat: "witchHat", hold: "pumpkin", fx: "bats" } },
  { id: "thanksgiving", name: "Thanksgiving", region: "us", when: (d) => near(d, nthWeekday(d.getFullYear(), 11, 4, 4), 3, 1), deco: { hat: "pilgrimHat", fx: "leaves" } },
];
const SEASON_BY_ID = Object.fromEntries(SEASONS.map((s) => [s.id, s]));

const US_TZ = /^(America\/(New_York|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Nome|Adak|Boise|Detroit|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+|Menominee|Metlakatla|Yakutat)|Pacific\/Honolulu|US\/.+)$/;
const BR_TZ = /^(America\/(Sao_Paulo|Bahia|Fortaleza|Recife|Maceio|Belem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Eirunepe|Araguaina|Santarem|Noronha)|Brazil\/.+)$/;

/** "br" | "us" | "both" from the machine's time zone, then its locale. */
function detectRegion({ timeZone, locale } = {}) {
  let tz = timeZone;
  let loc = locale;
  try {
    const o = Intl.DateTimeFormat().resolvedOptions();
    tz ??= o.timeZone;
    loc ??= o.locale;
  } catch {}
  if (BR_TZ.test(tz || "")) return "br";
  if (US_TZ.test(tz || "")) return "us";
  const l = String(loc || process.env.LANG || "").replace("_", "-").toLowerCase();
  if (l.startsWith("pt-br")) return "br";
  if (l.startsWith("en-us")) return "us";
  return "both";
}

function resolveRegion(region = "auto", detect = {}) {
  return region === "br" || region === "us" || region === "both" ? region : detectRegion(detect);
}

/** The season active on `date` for `region`, or null. `force` (a season id) wins, for testing. */
function activeSeason(date = new Date(), region = "auto", { force = "", detect = {} } = {}) {
  if (force && SEASON_BY_ID[force]) return SEASON_BY_ID[force];
  const r = resolveRegion(region, detect);
  return SEASONS.find((s) => (s.region === "all" || r === "both" || s.region === r) && s.when(date)) || null;
}

module.exports = { SEASONS, SEASON_BY_ID, easterSunday, nthWeekday, detectRegion, resolveRegion, activeSeason };
