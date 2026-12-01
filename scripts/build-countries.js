// Einmalig: Länderdaten von Wikidata holen und bereinigt als data/countries.json speichern.
// Aufruf: node scripts/build-countries.js
const fs = require("fs"), path = require("path");

const QUERY = `SELECT ?name ?capName ?contName ?pop ?iso ?num ?coord WHERE {
  ?c wdt:P31 wd:Q3624078; wdt:P297 ?iso.
  FILTER NOT EXISTS {?c wdt:P31 wd:Q3024240}
  OPTIONAL{?c wdt:P36 ?cap. ?cap rdfs:label ?capName FILTER(lang(?capName)="de")}
  OPTIONAL{?c wdt:P30 ?cont. ?cont rdfs:label ?contName FILTER(lang(?contName)="de")}
  OPTIONAL{?c wdt:P1082 ?pop}
  OPTIONAL{?c wdt:P299 ?num}
  OPTIONAL{?c wdt:P625 ?coord}
  ?c rdfs:label ?name FILTER(lang(?name)="de") }`;

// Korrekturen für Fälle, in denen Wikidata mehrdeutig oder unvollständig ist
const FIX = {
  NG: { cap: "Abuja" }, AG: { cap: "St. John’s" }, ZA: { cap: "Pretoria" }, YE: { cap: "Sanaa" },
  SZ: { cap: "Mbabane" }, BO: { cap: "Sucre" }, LK: { cap: null }, PS: { cap: null }, IL: { cap: null },
  NL: { n: "Niederlande" }, NR: { n: "Nauru" }, CN: { n: "China" }, US: { n: "USA" },
  KI: { cap: "Tarawa" }, VA: { n: "Vatikan" },
  TR: { cont: null }, RU: { cont: null }, KZ: { cont: null }, GE: { cont: null }, AZ: { cont: null },
  AM: { cont: null }, CY: { cont: null }, EG: { cont: "Afrika" }, PA: { cont: "Nordamerika" },
};

(async () => {
  const url = "https://query.wikidata.org/sparql?query=" + encodeURIComponent(QUERY);
  const res = await fetch(url, { headers: { Accept: "application/sparql-results+json", "User-Agent": "TaeglichSchlauer/1.0 (https://github.com/gubsertimo/taeglich-schlauer)" } });
  const rows = (await res.json()).results.bindings;
  const m = {};
  for (const b of rows) {
    const k = b.iso.value;
    const e = (m[k] ||= { code: k.toLowerCase(), n: b.name.value, caps: new Set(), conts: new Set(), pop: 0 });
    if (b.capName) e.caps.add(b.capName.value);
    if (b.contName) e.conts.add(b.contName.value);
    if (b.pop) e.pop = Math.max(e.pop, +b.pop.value);
    if (b.num && !e.num) e.num = b.num.value;
    if (b.coord && !e.coord) { const [lon, lat] = b.coord.value.match(/-?[0-9.]+/g).map(Number); e.coord = [Math.round(lat * 100) / 100, Math.round(lon * 100) / 100]; }
  }
  const out = Object.entries(m).map(([k, e]) => {
    const f = FIX[k] || {};
    const cap = "cap" in f ? f.cap : e.caps.size === 1 ? [...e.caps][0] : null;
    const cont = "cont" in f ? f.cont : e.conts.size === 1 ? [...e.conts][0] : null;
    return { code: e.code, num: e.num || null, name: f.n || e.n, capital: cap, continent: cont, pop: e.pop || null, coord: e.coord || null };
  }).sort((a, b) => a.name.localeCompare(b.name, "de"));
  fs.writeFileSync(path.join(__dirname, "..", "data", "countries.json"), JSON.stringify(out, null, 1));
  console.log(out.length, "Länder gespeichert");
})();
