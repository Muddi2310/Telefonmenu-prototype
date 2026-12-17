/*
 * Konsistenstest: kontrollerer, at reglerne i src/statuslogik.js er de samme som
 * i den kørbare prototype (prototype/index.html). Uden denne test kunne
 * unit testene bestå, selv om prototypen gjorde noget andet.
 */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../src/statuslogik.js");
const { P, html } = require("./prototype.js");

// Objekter fra sandkassen har en anden prototype, så de sammenlignes som JSON.
const ens = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));

test.describe("Modulet og prototypen bruger samme data", () => {
  test("de syv faser er de samme", () => ens(L.PHASES, P.PHASES));
  test("teksterne for 'hvem venter vi på' er de samme", () => ens(L.VENTER, P.VENTER));
  test("ordene, der sender et spørgsmål til en medarbejder, er de samme", () => ens(L.ESCALATE, P.ESCALATE));
  test("standardgrænserne for forældet status og gentaget opkald er de samme", () => {
    assert.equal(L.STANDARD.stale, P.SET.stale);
    assert.equal(L.STANDARD.repeat, P.SET.repeat);
  });
});

test.describe("Modulet og prototypen giver samme resultat på prototypens ni sager", () => {
  const sager = P.fixtures();
  for (const c of sager) {
    test("ordre " + c.nr + ": forsinket, forældet, statustekst og status-SMS", () => {
      assert.equal(L.isLate(c), P.isLate(c));
      assert.equal(L.isStale(c, P.SET.stale), P.isStale(c));
      assert.equal(L.nextOf(c), P.nextOf(c));
      assert.equal(L.statusText(c), P.statusText(c));
      assert.equal(L.statusSms(c), P.statusSms(c));
    });
  }
});

test.describe("Reglerne, der ligger i brugerfladens kode, findes uændret i prototypen", () => {
  // Disse regler ligger i prototypens hændelseshåndtering og kan ikke køres uden
  // en browser. Testen sikrer, at linjen, modulet er bygget på, stadig står der.
  const linjer = {
    "rykket dato kræver årsag": "if (datoSkift && c.dato && parse(dato) > parse(c.dato) && !aarsag)",
    "to mislykkede forsøg giver en medarbejder": "if (call.tries >= 2)",
    "forsinkelse eller gentaget opkald giver forrang": "call.prio = call.prio || late || again;",
    "gentaget opkald inden for grænsen": "const again = !!(c.sidsteOpkald && daysSince(c.sidsteOpkald) <= SET.repeat);",
    "forældet status læses ikke op": "if (isStale(c)){",
    "klage og økonomi går til en medarbejder": "const esc0 = ESCALATE.find(w => t.includes(w));",
    "udfald ved læg på": 'if (!call.outcome) call.outcome = (call.heard || call.faq) ? "løst_selv" : "afbrudt";',
    "tast 0 giver en medarbejder": 'if ((!isEntry && k === "0") || (isEntry && k === "*")){'
  };
  for (const [navn, linje] of Object.entries(linjer)) {
    test(navn, () => assert.ok(html.includes(linje), "Linjen findes ikke længere i prototypen: " + linje));
  }
});
