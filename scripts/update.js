// Holt aktuelle Nachrichten (20 Minuten, SRF) und die Wikipedia-Artikelliste.
// Läuft automatisch auf GitHub (siehe .github/workflows/update.yml), lokal: node scripts/update.js
const fs = require("fs"), path = require("path");
const DATA = path.join(__dirname, "..", "data");
const UA = { "User-Agent": "TaeglichSchlauer/1.0 (https://github.com/gubsertimo/taeglich-schlauer)" };

const FEEDS = [
  { source: "20 Minuten", url: "https://partner-feeds.20min.ch/rss/20minuten" },
  { source: "SRF News", url: "https://www.srf.ch/news/bnf/rss/1646" },
];

const decode = s => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&amp;/g, "&");
const tag = (xml, t) => { const m = xml.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? decode(m[1]).trim() : ""; };

async function news() {
  const all = [];
  for (const f of FEEDS) {
    try {
      const xml = await (await fetch(f.url, { headers: UA })).text();
      for (const item of xml.split("<item>").slice(1)) {
        const desc = tag(item, "description");
        const img = (item.match(/<enclosure[^>]*url="([^"]+)"/) || desc.match(/<img[^>]*src="([^"]+)"/) || [])[1] || null;
        const title = tag(item, "title"), link = tag(item, "link");
        if (!title || !link) continue;
        all.push({
          id: link, source: f.source, title,
          teaser: desc.replace(/<[^>]+>/g, "").trim().slice(0, 300),
          link, image: img, date: new Date(tag(item, "pubDate") || Date.now()).toISOString(),
        });
      }
      console.log(f.source, "ok");
    } catch (e) { console.warn(f.source, "Fehler:", e.message); }
  }
  if (!all.length) return console.warn("Keine News geladen, alte Datei bleibt.");
  all.sort((a, b) => b.date.localeCompare(a.date));
  fs.writeFileSync(path.join(DATA, "news.json"), JSON.stringify({ updated: new Date().toISOString(), items: all.slice(0, 80) }));
  console.log(all.length, "News gespeichert");
}

async function wikiList() {
  const file = path.join(DATA, "wiki.json");
  if (fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < 7 * 864e5 && !process.argv.includes("--wiki")) return;
  const titles = [];
  for (const cat of ["Wikipedia:Exzellent", "Wikipedia:Lesenswert"]) {
    let cont = "";
    do {
      const u = `https://de.wikipedia.org/w/api.php?action=query&list=categorymembers&cmtitle=Kategorie:${encodeURIComponent(cat)}&cmnamespace=0&cmlimit=500&format=json${cont ? "&cmcontinue=" + encodeURIComponent(cont) : ""}`;
      let j;
      for (let tryNo = 1; !j; tryNo++) {
        await new Promise(r => setTimeout(r, 1500 * tryNo));
        const res = await fetch(u, { headers: UA });
        if (res.ok) j = await res.json();
        else if (tryNo >= 5) throw new Error("Wikipedia antwortet nicht: " + res.status);
      }
      titles.push(...j.query.categorymembers.map(p => p.title));
      cont = j.continue?.cmcontinue;
    } while (cont);
  }
  fs.writeFileSync(file, JSON.stringify([...new Set(titles)]));
  console.log(titles.length, "Wikipedia-Titel gespeichert");
}

(async () => {
  fs.mkdirSync(DATA, { recursive: true });
  await news();
  // Fehler bei Wikipedia sind nicht schlimm: dann nimmt die App zufällige Artikel
  try { await wikiList(); } catch (e) { console.warn("Wikipedia-Liste übersprungen:", e.message); }
})();
