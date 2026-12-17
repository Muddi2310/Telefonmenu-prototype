/*
 * Unit tests af forretningsreglerne i Statuslinjen.
 * Kør med: npm test   (kræver Node.js 18 eller nyere, ingen pakker)
 *
 * Alle tests bruger en fast dato for "i dag", så resultatet ikke afhænger af,
 * hvornår testene køres. Sagerne er fiktive.
 */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../src/statuslogik.js");
const { P } = require("./prototype.js");

const IDAG = new Date(2026, 11, 17); // 17. december 2026
const dage = (n) => L.addDays(n, IDAG);
const FAQ = P.FAQ; // prototypens eget vidensgrundlag

function sag(ekstra) {
  return Object.assign({
    nr: "90001", kunde: "Testfamilie", tlf: "+45 20 00 00 01",
    fase: 3, dato: dage(5), opr: dage(5), aarsag: "", venter: "solee",
    handling: "", opd: dage(-1), pl: "pl1", sidsteOpkald: null
  }, ekstra);
}

/* ---------------- Lag 1: statusmodel ---------------- */
test.describe("Lag 1: statusmodel", () => {
  test("en sag er forsinket, når den forventede dato ligger efter den oprindelige", () => {
    assert.equal(L.isLate(sag({ dato: dage(9), opr: dage(5) })), true);
  });

  test("en sag er ikke forsinket, når datoen er uændret eller mangler", () => {
    assert.equal(L.isLate(sag()), false);
    assert.equal(L.isLate(sag({ dato: "", opr: "" })), false);
  });

  test("status er forældet efter mere end 14 dage uden opdatering", () => {
    assert.equal(L.isStale(sag({ opd: dage(-15) }), 14, IDAG), true);
    assert.equal(L.isStale(sag({ opd: dage(-14) }), 14, IDAG), false);
  });

  test("en sag i drift regnes aldrig som forældet", () => {
    assert.equal(L.isStale(sag({ fase: 7, opd: dage(-90) }), 14, IDAG), false);
  });

  test("statusteksten nævner fase, hvem vi venter på og næste trin med dato", () => {
    const t = L.statusText(sag({ venter: "leverandor" }));
    assert.match(t, /fase 3 af 7: materialer bestilt/);
    assert.match(t, /Vi venter på leverandøren/);
    assert.match(t, /Næste trin er tagmontage, forventet/);
  });

  test("ved forsinkelse oplyser statusteksten både den gamle dato, den nye dato og årsagen", () => {
    const t = L.statusText(sag({ dato: dage(9), opr: dage(5), aarsag: "inverteren er i restordre" }));
    assert.match(t, /Datoen er rykket fra .+ til .+, fordi inverteren er i restordre\./);
  });

  test("venter sagen på kunden, siger statusteksten, hvad kunden skal gøre", () => {
    const t = L.statusText(sag({ venter: "kunde", dato: "", opr: "", handling: "Du mangler at booke en tid." }));
    assert.match(t, /Sagen venter på dig\. Du mangler at booke en tid\./);
    assert.match(t, /Datoen bliver fastlagt, når du har booket\./);
  });

  test("statusteksten for en sag i drift henviser til teknikeren", () => {
    assert.match(L.statusText(sag({ fase: 7 })), /i drift.+teknikeren/);
  });

  test("status-SMS'en indeholder ordrenummer og årsag til forsinkelse", () => {
    const s = L.statusSms(sag({ dato: dage(9), opr: dage(5), aarsag: "montageholdet er syge" }));
    assert.match(s, /^Solée: Status for ordre 90001/);
    assert.match(s, /Rykket fra .+, fordi montageholdet er syge\./);
  });
});

/* ---------------- Lag 2: automatisk SMS ---------------- */
test.describe("Lag 2: automatisk SMS ved hændelser", () => {
  test("en rykket dato uden årsag bliver afvist, og der sendes ingen SMS", () => {
    const r = L.registrerHaendelse(sag(), { fase: 3, dato: dage(10), aarsag: "" }, IDAG);
    assert.equal(r.ok, false);
    assert.equal(r.sms, null);
  });

  test("en rykket dato med årsag giver en SMS med årsagen, og sagen bliver forsinket", () => {
    const r = L.registrerHaendelse(sag(), { fase: 3, dato: dage(10), aarsag: "leverandøren er forsinket" }, IDAG);
    assert.equal(r.ok, true);
    assert.equal(r.sms.type, "dato");
    assert.match(r.sms.tekst, /Årsag: leverandøren er forsinket\./);
    assert.equal(L.isLate(r.sag), true);
  });

  test("en fremrykket dato kræver ikke årsag", () => {
    const r = L.registrerHaendelse(sag(), { fase: 3, dato: dage(2), aarsag: "" }, IDAG);
    assert.equal(r.ok, true);
    assert.equal(r.sms.type, "dato");
  });

  test("et faseskift giver en SMS og nulstiller forsinkelsen", () => {
    const før = sag({ dato: dage(9), opr: dage(5), aarsag: "restordre" });
    const r = L.registrerHaendelse(før, { fase: 4, dato: dage(12) }, IDAG);
    assert.equal(r.sms.type, "fase");
    assert.match(r.sms.tekst, /er nu i fase 4 af 7: tagmontage\. Næste trin: elektriker/);
    assert.equal(r.sag.aarsag, "");
    assert.equal(L.isLate(r.sag), false);
  });

  test("skifter sagen til fase 7, får kunden besked om, at anlægget er i drift", () => {
    const r = L.registrerHaendelse(sag({ fase: 6 }), { fase: 7, dato: "" }, IDAG);
    assert.match(r.sms.tekst, /er nu i drift/);
  });

  test("ændres hverken fase eller dato, sendes der ingen SMS", () => {
    const s = sag();
    const r = L.registrerHaendelse(s, { fase: s.fase, dato: s.dato }, IDAG);
    assert.equal(r.ok, true);
    assert.equal(r.sms, null);
  });

  test("en hændelse sætter 'sidst opdateret' til i dag", () => {
    const r = L.registrerHaendelse(sag({ opd: dage(-20) }), { fase: 4, dato: dage(8) }, IDAG);
    assert.equal(r.sag.opd, L.iso(IDAG));
  });

  test("den oprindelige sag ændres ikke (ingen sideeffekter)", () => {
    const s = sag();
    L.registrerHaendelse(s, { fase: 4, dato: dage(8) }, IDAG);
    assert.equal(s.fase, 3);
  });
});

/* ---------------- Lag 3: telefonmenu ---------------- */
test.describe("Lag 3: telefonmenu og identifikation", () => {
  test("hovedmenuen sender hver tast det rigtige sted hen", () => {
    assert.deepEqual(L.hovedmenu("1"), { handling: "viderestil", til: "tekniker" });
    assert.deepEqual(L.hovedmenu("2"), { handling: "identifikation" });
    assert.deepEqual(L.hovedmenu("3"), { handling: "viderestil", til: "salg" });
    assert.deepEqual(L.hovedmenu("5"), { handling: "ugyldigt" });
  });

  test("tast 0 giver altid en medarbejder", () => {
    assert.deepEqual(L.hovedmenu("0"), { handling: "viderestil", til: "medarbejder" });
  });

  test("et ukendt ordrenummer giver ingen sag", () => {
    const sager = [sag()];
    assert.equal(L.findCase("12345", sager), null);
    assert.equal(L.findCase("90001", sager).nr, "90001");
  });

  test("opkaldsnummeret foreslår kun en sag, hvis nummeret er registreret", () => {
    const sager = [sag()];
    assert.equal(L.forslagFraNummer("+45 20 00 00 01", sager).nr, "90001");
    assert.equal(L.forslagFraNummer("+45 31 99 88 77", sager), null);
  });

  test("efter to mislykkede forsøg går opkaldet til en medarbejder", () => {
    const første = L.identifikationsforsoeg(0, false);
    assert.equal(første.udfald, "proev_igen");
    assert.equal(L.identifikationsforsoeg(første.forsoeg, false).udfald, "medarbejder");
  });

  test("SMS-koden skal være de rigtige fire cifre", () => {
    assert.equal(L.kodeKorrekt("4821", "4821"), true);
    assert.equal(L.kodeKorrekt("4822", "4821"), false);
    assert.equal(L.kodeKorrekt("482", "482"), false);
  });

  test("forældet status læses ikke op, kunden stilles videre", () => {
    const r = L.efterIdentifikation(sag({ opd: dage(-21) }), {}, IDAG);
    assert.deepEqual(r, { handling: "viderestil", til: "medarbejder", grund: "forældet status" });
  });

  test("en forsinket sag giver forrang til projektlederen", () => {
    const r = L.efterIdentifikation(sag({ dato: dage(9), opr: dage(5), aarsag: "x" }), {}, IDAG);
    assert.equal(r.handling, "laes_status");
    assert.equal(r.forrang, true);
    assert.equal(r.forsinket, true);
  });

  test("et gentaget opkald inden for 7 dage giver forrang", () => {
    assert.equal(L.efterIdentifikation(sag({ sidsteOpkald: dage(-3) }), {}, IDAG).forrang, true);
    assert.equal(L.efterIdentifikation(sag({ sidsteOpkald: dage(-10) }), {}, IDAG).forrang, false);
  });

  test("en almindelig sag får status læst op uden forrang", () => {
    const r = L.efterIdentifikation(sag(), {}, IDAG);
    assert.equal(r.handling, "laes_status");
    assert.equal(r.forrang, false);
  });
});

/* ---------------- Lag 4: talebaseret assistent ---------------- */
test.describe("Lag 4: svar fra det faste vidensgrundlag", () => {
  test("et spørgsmål om netanmeldelse får svaret om netanmeldelse", () => {
    const r = L.besvar("Hvad er en netanmeldelse?", FAQ);
    assert.equal(r.type, "svar");
    assert.equal(r.id, "net");
  });

  test("en klage går altid til en medarbejder", () => {
    const r = L.besvar("Jeg vil klage over min faktura", FAQ);
    assert.equal(r.type, "overdrag");
    assert.equal(r.ord, "klage");
  });

  test("et spørgsmål uden for vidensgrundlaget bliver overdraget i stedet for gættet", () => {
    assert.deepEqual(L.besvar("Kan I fjerne affaldet bagefter?", FAQ), { type: "overdrag", grund: "usikkert svar" });
  });

  test("fejl på anlægget sendes videre til teknikeren", () => {
    const r = L.besvar("Mit anlæg virker ikke", FAQ);
    assert.equal(r.action, "tekniker");
  });

  test("et tomt spørgsmål giver intet svar", () => {
    assert.deepEqual(L.besvar("   ", FAQ), { type: "tomt" });
  });

  test("hvert spørgsmål i vidensgrundlaget finder sit eget svar", () => {
    for (const f of FAQ) assert.equal(L.besvar(f.q, FAQ).id, f.id, "spørgsmålet: " + f.q);
  });
});

/* ---------------- Opkaldets udfald ---------------- */
test.describe("Opkaldets udfald", () => {
  test("lægger kunden på efter at have hørt status, er opkaldet løst uden medarbejder", () => {
    assert.equal(L.udfaldVedLaegPaa({ heard: true }), "løst_selv");
    assert.equal(L.udfaldVedLaegPaa({ faq: true }), "løst_selv");
  });

  test("lægger kunden på uden svar, registreres det som afbrudt", () => {
    assert.equal(L.udfaldVedLaegPaa({}), "afbrudt");
  });

  test("et viderestillet opkald beholder sit udfald", () => {
    assert.equal(L.udfaldVedLaegPaa({ outcome: "projektleder", heard: true }), "projektleder");
  });
});
