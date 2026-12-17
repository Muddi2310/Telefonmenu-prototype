/*
 * Statuslinjen: forretningsregler fra prototypen samlet som rene funktioner.
 *
 * Reglerne er taget fra prototype/index.html. Her er de skilt fra brugerfladen,
 * så de kan testes automatisk. Dato for "i dag" og indstillinger sendes med som
 * parametre i stedet for at blive læst fra browseren.
 *
 * Testen tests/konsistens.test.js kontrollerer, at reglerne her giver samme
 * resultat som koden i prototypen.
 */
"use strict";

/* ---------- datoer ---------- */
const pad = (n) => String(n).padStart(2, "0");

function dag(d) {
  const x = d ? new Date(d) : new Date();
  x.setHours(0, 0, 0, 0);
  return x;
}
function iso(d) {
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
function parse(s) {
  if (!s) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function addDays(n, idag) {
  const d = dag(idag);
  d.setDate(d.getDate() + n);
  return iso(d);
}
function daysSince(s, idag) {
  return Math.round((dag(idag) - parse(s)) / 86400000);
}
function longDate(s) {
  return parse(s).toLocaleDateString("da-DK", { weekday: "long", day: "numeric", month: "long" });
}
function shortDate(s) {
  return parse(s).toLocaleDateString("da-DK", { day: "numeric", month: "long" });
}

/* ---------- data ---------- */
const PHASES = ["Ordre modtaget", "Projektering", "Materialer bestilt", "Tagmontage", "Elektriker", "Netanmeldelse", "I drift"];

const VENTER = {
  solee: { lbl: "Solée", say: "Vi arbejder på din sag" },
  leverandor: { lbl: "Leverandør", say: "Vi venter på leverandøren" },
  toemrer: { lbl: "Montagehold", say: "Vi venter på montageholdet" },
  elektriker: { lbl: "Elektriker", say: "Vi venter på elektrikeren" },
  netselskab: { lbl: "Netselskab", say: "Vi venter på dit netselskab" },
  kunde: { lbl: "Kunden", say: "Sagen venter på dig" },
  ingen: { lbl: "Ingen", say: "" }
};

const ESCALATE = ["klage", "utilfreds", "erstatning", "advokat", "refusion", "penge tilbage", "forkert faktura", "fejl i faktura", "rabat", "snyd", "aflys", "fortryd", "opsig", "vred"];

const STANDARD = { stale: 14, repeat: 7, code: true };

/* ---------- lag 1: statusmodel ---------- */

/** Sagen er forsinket, når den forventede dato ligger efter den oprindelige. */
const isLate = (c) => !!(c.dato && c.opr && parse(c.dato) > parse(c.opr));

/** Status er forældet, når en sag i gang ikke er opdateret inden for grænsen. */
const isStale = (c, stale = STANDARD.stale, idag) => c.fase < 7 && daysSince(c.opd, idag) > stale;

/** Næste fase, eller null når sagen er i drift. */
const nextOf = (c) => (c.fase < 7 ? PHASES[c.fase] : null);

/** Den tekst, telefonmenuen læser op. Fast skabelon, ingen sprogmodel. */
function statusText(c) {
  if (c.fase === 7) return "Din sag er i fase 7 af 7: i drift. Dit anlæg er sat i drift, og forløbet er afsluttet. Har du en fejl på anlægget, kan du taste 0 og bede om teknikeren.";
  const p = ["Din sag er i fase " + c.fase + " af 7: " + PHASES[c.fase - 1].toLowerCase() + "."];
  if (c.venter === "kunde") p.push("Sagen venter på dig. " + c.handling);
  else if (VENTER[c.venter].say) p.push(VENTER[c.venter].say + ".");
  const nx = nextOf(c).toLowerCase();
  if (c.dato) p.push("Næste trin er " + nx + ", forventet " + longDate(c.dato) + ".");
  else if (c.venter === "kunde") p.push("Næste trin er " + nx + ". Datoen bliver fastlagt, når du har booket.");
  else p.push("Næste trin er " + nx + ". Datoen er ikke fastlagt endnu.");
  if (isLate(c)) p.push("Datoen er rykket fra " + longDate(c.opr) + " til " + longDate(c.dato) + ", fordi " + c.aarsag + ".");
  p.push("Du får automatisk besked på SMS, hvis datoen ændrer sig.");
  return p.join(" ");
}

/** Den SMS, kunden får efter statusopslaget. */
function statusSms(c) {
  if (c.fase === 7) return "Solée: Ordre " + c.nr + " er i drift. Ved fejl på anlægget, ring og vælg tast 1.";
  let t = "Solée: Status for ordre " + c.nr + ": fase " + c.fase + " af 7, " + PHASES[c.fase - 1].toLowerCase() + ". ";
  if (c.venter === "kunde") t += c.handling + " ";
  t += "Næste trin: " + nextOf(c).toLowerCase() + (c.dato ? ", forventet " + shortDate(c.dato) : ", dato ikke fastlagt") + ".";
  if (isLate(c)) t += " Rykket fra " + shortDate(c.opr) + ", fordi " + c.aarsag + ".";
  return t;
}

/* ---------- lag 2: automatisk SMS ved hændelser ---------- */

/**
 * Projektlederen registrerer en hændelse (ny fase eller ny dato).
 * Svarer til saveEdit() i prototypen. Returnerer den opdaterede sag og den SMS,
 * der skal sendes, eller en fejl, hvis en rykket dato mangler årsag.
 */
function registrerHaendelse(c, { fase, dato, aarsag = "" }, idag) {
  aarsag = String(aarsag).trim();
  const faseSkift = fase !== c.fase;
  const datoSkift = !faseSkift && dato !== c.dato && !!dato;
  if (datoSkift && c.dato && parse(dato) > parse(c.dato) && !aarsag) {
    return { ok: false, fejl: "Skriv en årsag, når datoen rykkes.", sag: c, sms: null };
  }
  const s = Object.assign({}, c);
  const gammel = s.dato;
  if (faseSkift) { s.fase = fase; s.dato = dato; s.opr = dato; s.aarsag = ""; }
  else { if (datoSkift && !s.opr) s.opr = gammel || dato; s.dato = dato; s.aarsag = aarsag; }
  s.opd = iso(dag(idag));
  let sms = null;
  if (faseSkift) {
    const tekst = s.fase === 7
      ? "Solée: Ordre " + s.nr + " er nu i drift. Tak for samarbejdet. Ved fejl, ring og vælg tast 1."
      : "Solée: Ordre " + s.nr + " er nu i fase " + s.fase + " af 7: " + PHASES[s.fase - 1].toLowerCase() + ". Næste trin: " + nextOf(s).toLowerCase() + (s.dato ? ", forventet " + shortDate(s.dato) : "") + ". Du får besked, hvis datoen ændrer sig.";
    sms = { type: "fase", tekst };
  } else if (datoSkift) {
    const tekst = "Solée: Datoen for " + nextOf(s).toLowerCase() + " på ordre " + s.nr + " er ændret" + (gammel ? " fra " + shortDate(gammel) : "") + " til " + shortDate(s.dato) + "." + (s.aarsag ? " Årsag: " + s.aarsag + "." : "") + " Du får besked, hvis noget ændrer sig igen.";
    sms = { type: "dato", tekst };
  }
  return { ok: true, fejl: null, sag: s, sms };
}

/* ---------- lag 3: telefonmenu ---------- */

/** Hovedmenuen. Tast 0 giver altid en medarbejder. */
function hovedmenu(k) {
  if (k === "0") return { handling: "viderestil", til: "medarbejder" };
  if (k === "1") return { handling: "viderestil", til: "tekniker" };
  if (k === "2") return { handling: "identifikation" };
  if (k === "3") return { handling: "viderestil", til: "salg" };
  return { handling: "ugyldigt" };
}

/** Find sagen ud fra ordrenummeret. */
const findCase = (nr, cases) => cases.find((c) => c.nr === nr) || null;

/** Opkaldsnummeret bruges kun som forslag til, hvilken sag kunden ringer om. */
const forslagFraNummer = (tlf, cases) => cases.find((c) => c.tlf === tlf) || null;

/** Efter to mislykkede forsøg (ordrenummer eller SMS-kode) går opkaldet til en medarbejder. */
function identifikationsforsoeg(forsoegFoer, lykkedes) {
  if (lykkedes) return { udfald: "identificeret", forsoeg: forsoegFoer };
  const forsoeg = forsoegFoer + 1;
  return { udfald: forsoeg >= 2 ? "medarbejder" : "proev_igen", forsoeg };
}

/** Kontrol af SMS-koden på fire cifre. */
const kodeKorrekt = (indtastet, kode) => typeof indtastet === "string" && indtastet.length === 4 && indtastet === kode;

/**
 * Hvad sker der, når kunden er identificeret? Svarer til afterIdent() og readStatus().
 * Forældet status læses ikke op. Forsinket sag eller gentaget opkald giver forrang.
 */
function efterIdentifikation(c, indstillinger = STANDARD, idag) {
  const set = Object.assign({}, STANDARD, indstillinger);
  if (isStale(c, set.stale, idag)) return { handling: "viderestil", til: "medarbejder", grund: "forældet status" };
  const late = isLate(c);
  const again = !!(c.sidsteOpkald && daysSince(c.sidsteOpkald, idag) <= set.repeat);
  return { handling: "laes_status", forrang: late || again, forsinket: late, gentagetOpkald: again };
}

/* ---------- lag 4: talebaseret assistent (fast vidensgrundlag) ---------- */

/**
 * Samme algoritme som ask() i prototypen: klage og økonomi går altid til en
 * medarbejder; ellers vælges det svar med flest nøgleord; uden match overdrages.
 */
function besvar(spoergsmaal, faq) {
  const q = String(spoergsmaal || "").trim();
  if (!q) return { type: "tomt" };
  const t = " " + q.toLowerCase().replace(/[.,!?;:]/g, " ") + " ";
  const ord = ESCALATE.find((w) => t.includes(w));
  if (ord) return { type: "overdrag", grund: "klage, økonomi eller aftale", ord };
  let best = null, score = 0;
  faq.forEach((f) => {
    const s = f.kw.reduce((n, w) => n + (t.includes(w) ? 1 : 0), 0);
    if (s > score) { score = s; best = f; }
  });
  if (!best) return { type: "overdrag", grund: "usikkert svar" };
  return { type: "svar", id: best.id, svar: best.a, score, action: best.action || null };
}

/* ---------- opkaldets udfald ---------- */

/** Lægger kunden på uden at være stillet videre, er opkaldet løst, hvis status eller et svar blev givet. */
function udfaldVedLaegPaa({ outcome = null, heard = false, faq = false }) {
  if (outcome) return outcome;
  return heard || faq ? "løst_selv" : "afbrudt";
}

const api = {
  pad, dag, iso, parse, addDays, daysSince, longDate, shortDate,
  PHASES, VENTER, ESCALATE, STANDARD,
  isLate, isStale, nextOf, statusText, statusSms,
  registrerHaendelse, hovedmenu, findCase, forslagFraNummer,
  identifikationsforsoeg, kodeKorrekt, efterIdentifikation, besvar, udfaldVedLaegPaa
};

if (typeof module !== "undefined" && module.exports) module.exports = api;
else if (typeof window !== "undefined") window.Statuslogik = api;
