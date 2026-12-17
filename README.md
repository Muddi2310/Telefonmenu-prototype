# Statuslinjen

Prototype til bachelorprojektet om Solée ApS (Professionsbachelor i økonomi og informationsteknologi, Erhvervsakademi København, 2026).

Prototypen viser den anbefalede løsning på kundernes statushenvendelser:

1. **Statusmodel.** Hver sag har fase (1 til 7), forventet dato, årsag til eventuel forsinkelse, hvem vi venter på og hvornår status sidst blev opdateret.
2. **Automatisk SMS.** Når projektlederen ændrer fase eller dato, får kunden besked. En rykket dato kan ikke gemmes uden årsag.
3. **Statusopslag i telefonmenuen.** Kunden ringer op, identificeres med ordrenummer og SMS-kode og får sin status læst op efter en fast skabelon. Tast 0 giver altid en medarbejder.
4. **Talebaseret assistent (betinget næste trin).** Svarer kun ud fra et fast vidensgrundlag og overdrager klager, økonomi og spørgsmål uden sikkert svar til en medarbejder.

Alle sager, navne og telefonnumre er fiktive. Prototypen ringer ikke rigtige numre op og sender ingen rigtige SMS'er.

## Indhold

```
prototype/index.html        Den kørbare prototype (én fil)
src/statuslogik.js          Forretningsreglerne som rene funktioner
tests/statuslogik.test.js   Unit tests af reglerne
tests/konsistens.test.js    Kontrol af, at reglerne er de samme som i prototypen
tests/prototype.js          Indlæser prototypens egen kode til konsistenstesten
testresultat.txt            Resultatet af seneste testkørsel
```

## Kør prototypen

Åbn `prototype/index.html` i en browser (Chrome, Edge eller Safari). Der skal ikke installeres noget.

Uden for Claude gemmes opkaldsloggen kun i det åbne vindue, og stemmen er browserens egen. Har browseren ingen dansk stemme, vises teksten i stedet.

## Kør testene

Kræver [Node.js](https://nodejs.org) version 18 eller nyere. Der bruges ingen eksterne pakker.

```
npm test
```

## Hvad testene dækker

Testene er unit tests. De kontrollerer, at prototypens regler virker som beskrevet i rapporten:

* **Lag 1, statusmodel:** hvornår en sag er forsinket eller har forældet status, og at statusteksten og status-SMS'en indeholder fase, næste trin, dato og årsag.
* **Lag 2, automatisk SMS:** at en rykket dato uden årsag afvises, at faseskift og datoændringer giver den rigtige SMS, og at der ikke sendes SMS, når intet er ændret.
* **Lag 3, telefonmenu:** tasterne i hovedmenuen, at tast 0 altid giver en medarbejder, identifikation med ordrenummer og SMS-kode, at to mislykkede forsøg går til en medarbejder, at forældet status ikke læses op, og at forsinkede sager og gentagne opkald inden for 7 dage giver forrang til projektlederen.
* **Lag 4, assistent:** at spørgsmål besvares fra vidensgrundlaget, at klager altid går til en medarbejder, og at spørgsmål uden sikkert svar overdrages.

Konsistenstesten indlæser koden direkte fra `prototype/index.html` og kontrollerer, at modulet giver samme resultat som prototypen på dens ni sager.

**Begrænsning:** Unit tests viser, at reglerne er implementeret korrekt. De viser ikke, om kunderne forstår løsningen, eller om antallet af statushenvendelser falder. Det kræver en brugertest med rigtige kunder, som ikke er gennemført.

## Brug af AI

Prototypen, modulet og testene er udviklet med hjælp fra Claude (Anthropic). Se rapportens afsnit om anvendelse af AI.

## Forfattere

Mohammed Omair Ali og Mohamad Kamal Fadi Hamad
