/*
 * Henter koden direkte fra prototype/index.html og kører den i en isoleret
 * sandkasse, så testene kan sammenligne modulet med det, prototypen faktisk gør.
 * Kun afsnittene uden brugerflade indlæses: hjælpere, data, tilstand og statusmodel.
 */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const HTML_STI = path.join(__dirname, "..", "prototype", "index.html");
const html = fs.readFileSync(HTML_STI, "utf8");

function afsnit(fra, til) {
  const a = html.indexOf(fra);
  const b = html.indexOf(til, a);
  if (a < 0 || b < 0) throw new Error("Kunne ikke finde afsnittet '" + fra + "' i prototypen");
  return html.slice(a, b);
}

const kode =
  afsnit("/* ---------- hjælpere ---------- */", "/* ---------- lyd: klartone og tastetoner ---------- */") +
  afsnit("/* ---------- statusmodel ---------- */", "function sendSms(") +
  "\nglobalThis.__P = { PHASES, VENTER, FAQ, ESCALATE, SCEN, OUT, fixtures, SET, isLate, isStale, nextOf, statusText, statusSms, daysSince, findCase };";

const sandkasse = { localStorage: { getItem: () => null, setItem: () => {} }, console };
vm.createContext(sandkasse);
vm.runInContext(kode, sandkasse, { filename: "prototype/index.html" });

module.exports = { P: sandkasse.__P, html };
