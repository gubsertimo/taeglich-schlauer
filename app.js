// ============ Täglich schlauer – App-Logik ============
const NEW_PER_DAY = 6;
const STORE = "taeglich-schlauer-v1";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const byId = Object.fromEntries(CARDS.map(c => [c.id, c]));

const EXTRA = {
  wiki:   { name: "Endlos-Wissen", emoji: "📚", color: "#ec4899" },
  news:   { name: "News",          emoji: "📰", color: "#f97316" },
  laender:{ name: "Länder-Quiz",   emoji: "🚩", color: "#06b6d4" },
};
const catInfo = k => CATEGORIES[k] || EXTRA[k];

// ---------- Speicher ----------
const today = () => new Date().toLocaleDateString("sv-SE");
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return d.toLocaleDateString("sv-SE"); };
let S = Object.assign({ seen: {}, saved: [], streak: 0, lastDone: null, right: 0, answered: 0, daily: null, wikiSeen: [], newsSeen: [] },
  JSON.parse(localStorage.getItem(STORE) || "{}"));
S.saved = S.saved.map(x => typeof x === "string" ? { key: "c:" + x, kind: "lesson", id: x } : x); // alte Version
const save = () => {
  S.wikiSeen = S.wikiSeen.slice(-3000); S.newsSeen = S.newsSeen.slice(-600);
  localStorage.setItem(STORE, JSON.stringify(S));
};

// ---------- Hilfen ----------
function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (const ch of seedStr) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = h << 13 | h >>> 19; }
  return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
const shuffle = (arr, r = Math.random) => { arr = [...arr]; for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
const ago = iso => {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 60) return `vor ${Math.max(m, 1)} Min.`;
  if (m < 1440) return `vor ${Math.round(m / 60)} Std.`;
  return `vor ${Math.round(m / 1440)} Tagen`;
};
const mio = n => n >= 1e9 ? (n / 1e9).toFixed(1).replace(".", ",") + " Mrd." : n >= 1e6 ? Math.round(n / 1e6) + " Mio." : Math.round(n / 1000) + " Tsd.";

// ---------- Daten laden ----------
const DATA = { countries: null, wiki: null, news: null };
const loadJSON = async (url) => { try { const r = await fetch(url + "?t=" + Date.now()); return r.ok ? r.json() : null; } catch { return null; } };
async function ensureData() {
  [DATA.countries, DATA.wiki, DATA.news] = await Promise.all([
    DATA.countries || loadJSON("data/countries.json"),
    DATA.wiki || loadJSON("data/wiki.json"),
    DATA.news || loadJSON("data/news.json"),
  ]);
}

// ---------- Inhalte erzeugen ----------
const ITEMS = {}; // key -> Objekt, für Klicks
const reg = it => (ITEMS[it.key] = it);

const lessonItem = c => reg({ key: "c:" + c.id, kind: "lesson", id: c.id, cat: c.cat, emoji: c.emoji, title: c.title, text: c.text, tip: c.tip });
const quizFromCard = (c, review) => reg({ key: "q:" + c.id + ":" + Math.random(), kind: "quiz", cat: c.cat,
  label: review ? "🔁 WIEDERHOLUNG" : "❓ QUIZ", q: c.q, a: c.a, c: c.c, tip: c.tip });

function countryQuiz() {
  const C = DATA.countries; if (!C) return null;
  const withCap = C.filter(x => x.capital), withCont = C.filter(x => x.continent);
  const sameCont = (x, list) => { const s = list.filter(y => y !== x && y.continent === x.continent); return s.length >= 2 ? s : list.filter(y => y !== x); };
  const three = (right, others) => { const opts = shuffle([right, ...shuffle(others).slice(0, 2)]); return { a: opts, c: opts.indexOf(right) }; };
  const base = { kind: "quiz", cat: "laender", label: "🚩 LÄNDER-QUIZ" };
  const type = pick(["cap", "cap", "rev", "cont", "flag", "flag", "pop"]);

  if (type === "cap" || type === "rev") {
    const x = pick(withCap), others = sameCont(x, withCap).filter(y => y.capital !== x.capital);
    if (type === "cap") {
      const o = three(x.capital, [...new Set(others.map(y => y.capital))]);
      return reg({ ...base, countries: [x.code], key: "l:" + Math.random(), q: `Was ist die Hauptstadt von ${x.name}?`, ...o,
        tip: `Die Hauptstadt von ${x.name} ist ${x.capital}.${x.continent ? ` ${x.name} liegt in ${x.continent}.` : ""}` });
    }
    const o = three(x.name, others.map(y => y.name));
    return reg({ ...base, countries: [x.code], key: "l:" + Math.random(), q: `${x.capital} ist die Hauptstadt von …`, ...o,
      tip: `${x.capital} ist die Hauptstadt von ${x.name}.` });
  }
  if (type === "cont") {
    const x = pick(withCont);
    const conts = ["Europa", "Asien", "Afrika", "Nordamerika", "Südamerika", "Ozeanien"];
    const o = three(x.continent, conts.filter(k => k !== x.continent));
    return reg({ ...base, countries: [x.code], key: "l:" + Math.random(), q: `Auf welchem Kontinent liegt ${x.name}?`, ...o,
      tip: `${x.name} liegt in ${x.continent}${x.capital ? `, Hauptstadt: ${x.capital}` : ""}.` });
  }
  if (type === "flag") {
    const x = pick(C);
    const o = three(x.name, sameCont(x, C).map(y => y.name));
    return reg({ ...base, countries: [x.code], key: "l:" + Math.random(), q: "Zu welchem Land gehört diese Flagge?", ...o,
      img: `https://flagcdn.com/w320/${x.code}.png`, tip: `Das ist die Flagge von ${x.name}${x.capital ? ` (Hauptstadt ${x.capital})` : ""}.` });
  }
  // pop: Welches Land hat mehr Einwohner? (nur bei deutlichem Unterschied)
  const big = C.filter(x => x.pop > 1e6);
  let x, y; do { x = pick(big); y = pick(big); } while (x === y || Math.max(x.pop, y.pop) / Math.min(x.pop, y.pop) < 2);
  const win = x.pop > y.pop ? x : y;
  const opts = shuffle([x.name, y.name]);
  return reg({ ...base, countries: [x.code, y.code], key: "l:" + Math.random(), q: "Welches Land hat mehr Einwohner?", a: opts, c: opts.indexOf(win.name),
    tip: `${x.name}: ca. ${mio(x.pop)} Einwohner · ${y.name}: ca. ${mio(y.pop)}.` });
}

async function wikiItem(tries = 0) {
  if (tries > 4) return null;
  let url;
  if (DATA.wiki?.length) {
    let t; let n = 0;
    do { t = pick(DATA.wiki); } while (S.wikiSeen.includes(t) && n++ < 30);
    url = "https://de.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(t.replace(/ /g, "_"));
  } else url = "https://de.wikipedia.org/api/rest_v1/page/random/summary";
  try {
    const r = await fetch(url, { headers: { "Api-User-Agent": "TaeglichSchlauer/1.0" } });
    if (!r.ok) return wikiItem(tries + 1);
    const d = await r.json();
    if (d.type !== "standard" || !d.extract || d.extract.length < 160) return wikiItem(tries + 1);
    let text = d.extract;
    if (text.length > 650) { text = text.slice(0, 650); text = text.slice(0, text.lastIndexOf(". ") + 1) || text + "…"; }
    return reg({ key: "w:" + d.title, kind: "wiki", cat: "wiki", title: d.title, desc: d.description || "", text,
      img: d.thumbnail?.source || null, coord: d.coordinates ? [d.coordinates.lat, d.coordinates.lon] : null, url: d.content_urls?.mobile?.page || d.content_urls?.desktop?.page });
  } catch { return null; }
}

function newsItem() {
  const n = DATA.news?.items?.find(x => !S.newsSeen.includes(x.id) && !$(`.slide[data-key="${CSS.escape("n:" + x.id)}"]`));
  return n ? reg({ ...n, key: "n:" + n.id, kind: "news", cat: "news" }) : null;
}

function unseenLesson(cat) {
  const shown = new Set($$('.slide[data-kind="lesson"]').map(s => s.dataset.key));
  const pool = CARDS.filter(c => !S.seen[c.id] && !shown.has("c:" + c.id) && (!cat || c.cat === cat));
  return pool.length ? lessonItem(pick(pool)) : null;
}

// Endlos-Mix: Wikipedia, Länder-Quiz, News, eigene Karten
const MIX = ["wiki", "laender", "lesson", "wiki", "news", "laender", "wiki", "news"];
let mixPos = 0;
async function nextItem(flavor) {
  if (flavor === "laender") return countryQuiz();
  if (flavor === "wiki") return wikiItem();
  if (flavor === "news") return newsItem() || wikiItem();
  if (flavor && CATEGORIES[flavor]) return unseenLesson(flavor) || (flavor === "erdkunde" ? countryQuiz() : wikiItem());
  const k = MIX[mixPos++ % MIX.length];
  if (k === "lesson") return unseenLesson() || wikiItem();
  if (k === "news") return newsItem() || countryQuiz();
  if (k === "laender") return countryQuiz();
  return (await wikiItem()) || countryQuiz();
}

// ---------- HTML ----------
function actionsHTML(it) {
  const saved = S.saved.some(s => s.key === it.key);
  return `<div class="actions">
    <button class="save ${saved ? "on" : ""}" title="Merken">${saved ? "🔖" : "📑"}</button>
    <button class="share" title="Teilen">↗️</button></div>`;
}
function itemHTML(it, hint) {
  const cat = catInfo(it.cat);
  const open = `<section class="slide" data-kind="${it.kind}" data-key="${esc(it.key)}" style="--c:${cat.color}"><div class="glow"></div>`;
  const hintHTML = hint ? '<div class="hint">↑ nach oben wischen</div>' : "";

  if (it.kind === "lesson") return open + `
    <div class="chip">${cat.emoji} ${cat.name}</div>
    <div class="big-emoji">${it.emoji}</div>
    <h2>${esc(it.title)}</h2><p>${esc(it.text)}</p>
    <div class="tip">💡 <b>Merke:</b> ${esc(it.tip)}</div>${actionsHTML(it)}${hintHTML}</section>`;

  if (it.kind === "wiki") return open + `
    <div class="chip">📚 Wissen</div>
    ${it.img ? `<img class="pic" src="${esc(it.img)}" alt="" loading="lazy">` : ""}
    <h2>${esc(it.title)}</h2>${it.desc ? `<div class="sub">${esc(it.desc)}</div>` : ""}
    <p>${esc(it.text)}</p>
    <div class="links"><a class="link" href="${esc(it.url)}" target="_blank" rel="noopener">Mehr lesen ↗</a>
    ${it.coord ? '<button class="link mapbtn">🗺️ Karte</button>' : ""}</div>
    <div class="src">Quelle: Wikipedia (CC BY-SA)</div>${actionsHTML(it)}${hintHTML}</section>`;

  if (it.kind === "news") return open + `
    ${it.image ? `<div class="bgimg" style="background-image:url('${esc(it.image)}')"></div>` : ""}
    <div class="chip">📰 ${esc(it.source)} · ${ago(it.date)}</div>
    <h2>${esc(it.title)}</h2><p>${esc(it.teaser)}</p>
    <a class="link" href="${esc(it.link)}" target="_blank" rel="noopener">Artikel lesen bei ${esc(it.source)} ↗</a>
    ${actionsHTML(it)}${hintHTML}</section>`;

  if (it.kind === "quiz") {
    const order = it.a.length > 2 ? shuffle(it.a.map((t, i) => ({ t, i }))) : it.a.map((t, i) => ({ t, i }));
    return open + `
    <div class="quiz-label">${it.label}${it.cat === "laender" ? "" : ` · ${cat.emoji} ${cat.name}`}</div>
    ${it.img ? `<img class="flag" src="${esc(it.img)}" alt="Flagge">` : ""}
    <h2>${esc(it.q)}</h2>
    <div class="answers">${order.map(o => `<button data-i="${o.i}">${esc(o.t)}</button>`).join("")}</div>
    <button class="idk">🤷 Weiß ich nicht</button>
    <div class="feedback"></div>
    ${it.countries ? '<button class="link mapbtn" hidden>🗺️ Wo liegt das?</button>' : ""}</section>`;
  }
  return "";
}

function endHTML() {
  const pct = S.answered ? Math.round(S.right / S.answered * 100) : 0;
  return `<section class="slide center" data-kind="end" style="--c:#a855f7"><div class="glow"></div>
    <div class="big-emoji">🎉</div>
    <h2>Tagesziel geschafft!</h2>
    <p>Stark! Deine Serie ist gesichert. Scroll einfach weiter: Ab hier geht es endlos weiter mit Wissen, Länder-Quiz und News.</p>
    <div class="stat-row">
      <div class="stat"><b class="st-streak">🔥 ${S.streak}</b><small>Tage am Stück</small></div>
      <div class="stat"><b>${Object.keys(S.seen).length + S.wikiSeen.length}</b><small>Karten gelernt</small></div>
      <div class="stat"><b>${pct}%</b><small>Quiz richtig</small></div>
    </div>
    <div class="hint">↑ weiter wischen</div></section>`;
}

// ---------- Feed ----------
let mode = "today", flavor = null, loading = false;
const feed = $("#feed");

function setFeed(html, endless, fl) {
  flavor = fl || null;
  feed.innerHTML = html + (endless ? '<div class="sentinel"></div>' : "");
  feed.scrollTop = 0;
  observe();
  if (endless) fillMore(html ? 3 : 4);
}

async function fillMore(n = 4) {
  const sentinel = feed.querySelector(".sentinel");
  if (!sentinel || sentinel._loading) return;
  sentinel._loading = true;
  let added = 0;
  for (let i = 0; i < n; i++) {
    const it = await nextItem(flavor);
    if (!sentinel.isConnected) return;
    if (it) { added++; sentinel.insertAdjacentHTML("beforebegin", itemHTML(it, !feed.querySelector(".slide"))); observeNew(); }
  }
  sentinel._loading = false;
  // falls man schon wieder fast unten ist: direkt weiter laden
  if (added && sentinel.getBoundingClientRect().top < innerHeight * 3) fillMore();
}

function buildDaily() {
  if (S.daily && S.daily.date === today()) return S.daily;
  const r = rng(today());
  let pool = CARDS.filter(c => !S.seen[c.id]);
  if (pool.length < NEW_PER_DAY) pool = pool.concat(CARDS.filter(c => S.seen[c.id]).sort((a, b) => S.seen[a.id].localeCompare(S.seen[b.id])).slice(0, NEW_PER_DAY * 2));
  const groups = {}; shuffle(pool, r).forEach(c => (groups[c.cat] ||= []).push(c));
  const cats = shuffle(Object.keys(groups), r), lessons = [];
  while (lessons.length < NEW_PER_DAY && cats.some(k => groups[k].length))
    for (const k of cats) if (groups[k].length && lessons.length < NEW_PER_DAY) lessons.push(groups[k].shift().id);
  const reviewPool = shuffle(Object.keys(S.seen).filter(id => byId[id] && !lessons.includes(id)), r);
  const quiz = [lessons[r() < .5 ? 0 : 1], reviewPool[0] || lessons[2], lessons[r() < .5 ? 4 : 5]].filter(Boolean);
  S.daily = { date: today(), lessons, quiz, done: false };
  save();
  return S.daily;
}

function renderToday() {
  const d = buildDaily();
  let html = "";
  d.lessons.forEach((id, i) => {
    if (!byId[id]) return;
    html += itemHTML(lessonItem(byId[id]), i === 0);
    const q = byId[d.quiz[(i - 1) / 2]];
    if (i % 2 === 1 && q) html += itemHTML(quizFromCard(q, !d.lessons.includes(q.id)));
  });
  html += endHTML();
  $("#progress").innerHTML = d.lessons.map(() => "<span></span>").join("");
  $("#progress").style.display = "flex";
  setFeed(html, true);
  updateProgress();
}

function renderNews() {
  $("#progress").style.display = "none";
  const items = (DATA.news?.items || []).filter(n => !S.newsSeen.includes(n.id)).slice(0, 30);
  const head = DATA.news ? `<section class="slide center" data-kind="info" style="--c:#f97316"><div class="glow"></div>
      <div class="big-emoji">📰</div><h2>Was gerade läuft</h2>
      <p>${items.length} neue Meldungen von 20 Minuten und SRF News.<br><small style="color:var(--muted)">Aktualisiert ${ago(DATA.news.updated)}</small></p>
      <div class="hint">↑ nach oben wischen</div></section>`
    : `<section class="slide center"><h2>News konnten nicht geladen werden</h2><p>Bist du online?</p></section>`;
  setFeed(head + items.map(n => itemHTML(reg({ ...n, key: "n:" + n.id, kind: "news", cat: "news" }))).join(""), true, "news");
}

function renderExplore() {
  const counts = {};
  CARDS.forEach(c => { counts[c.cat] ||= [0, 0]; counts[c.cat][1]++; if (S.seen[c.id]) counts[c.cat][0]++; });
  const tile = (k, v, sub, pct) => `<button class="cat" data-cat="${k}" style="--c:${v.color}">
      <span>${v.emoji}</span><b>${v.name}</b><small>${sub}</small>
      ${pct != null ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ""}</button>`;
  $("#page-explore").innerHTML = `<h3>Endlos lernen</h3><div class="grid">
      ${tile("wiki", EXTRA.wiki, "Tausende Wikipedia-Artikel")}
      ${tile("laender", EXTRA.laender, "Hauptstädte, Flaggen, Kontinente")}
      ${tile("weltkarte", { name: "Weltkarte", emoji: "🗺️", color: "#10b981" }, "Tippe auf ein Land und sieh, was es ist")}
    </div><h3>Themen</h3><div class="grid">${
    Object.entries(CATEGORIES).map(([k, v]) => tile(k, v, `${counts[k]?.[0] || 0} von ${counts[k]?.[1] || 0} gelernt`, counts[k] ? counts[k][0] / counts[k][1] * 100 : 0)).join("")}</div>
    <p class="note">Du hast schon ${Object.keys(S.seen).length + S.wikiSeen.length} Karten gelernt und ${S.answered} Quizfragen beantwortet.</p>`;
}

function renderCategory(cat) {
  $("#progress").style.display = "none";
  if (CATEGORIES[cat]) {
    const cards = shuffle(CARDS.filter(c => c.cat === cat));
    let html = "";
    cards.forEach((c, i) => { html += itemHTML(lessonItem(c), i === 0); if (i % 3 === 2) html += itemHTML(quizFromCard(cards[i - 1])); });
    setFeed(html, true, cat === "erdkunde" ? "laender" : "wiki");
  } else setFeed("", true, cat);
}

function renderSaved() {
  $("#progress").style.display = "none";
  const items = S.saved.map(s => s.kind === "lesson" ? (byId[s.id] && lessonItem(byId[s.id])) : reg(s)).filter(Boolean).reverse();
  setFeed(items.length ? items.map((it, i) => itemHTML(it, i === 0)).join("")
    : `<div class="empty">Noch nichts gemerkt.<br>Tippe auf 📑 bei einer Karte, um sie hier zu sammeln.</div>`, false);
}

// ---------- Beobachten: gesehen / Fortschritt / nachladen ----------
let io;
function observe() {
  io?.disconnect();
  io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target;
    if (el.classList.contains("sentinel")) return fillMore();
    const it = ITEMS[el.dataset.key];
    if (el.dataset.kind === "lesson" && it && !S.seen[it.id]) { S.seen[it.id] = today(); save(); updateProgress(); }
    if (el.dataset.kind === "wiki" && it && !S.wikiSeen.includes(it.title)) { S.wikiSeen.push(it.title); save(); }
    if (el.dataset.kind === "news" && it && !S.newsSeen.includes(it.id)) { S.newsSeen.push(it.id); save(); }
    if (el.dataset.kind === "end" && mode === "today") finishDay();
    // 3 Karten vor dem Ende schon nachladen
    const slides = $$("#feed .slide");
    if (feed.querySelector(".sentinel") && slides.indexOf(el) >= slides.length - 3) fillMore();
  }), { threshold: .6 });
  observeNew();
}
function observeNew() { $$("#feed .slide, #feed .sentinel").forEach(s => { if (!s._obs) { s._obs = 1; io.observe(s); } }); }

function updateProgress() {
  if (S.daily) $$("#progress span").forEach((s, i) => s.classList.toggle("on", !!S.seen[S.daily.lessons[i]]));
  $("#streak").textContent = "🔥 " + S.streak;
}

function finishDay() {
  if (S.daily.done) return;
  S.daily.done = true;
  if (S.lastDone !== today()) { S.streak = S.lastDone === yesterday() ? S.streak + 1 : 1; S.lastDone = today(); }
  save(); updateProgress();
  $$(".st-streak").forEach(b => b.textContent = "🔥 " + S.streak);
  toast("🔥 Tagesziel geschafft! Serie: " + S.streak);
}

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 1800);
}

// ---------- Klicks ----------
feed.addEventListener("click", e => {
  const slide = e.target.closest(".slide"); if (!slide) return;
  const it = ITEMS[slide.dataset.key]; if (!it) return;

  const ans = e.target.closest(".answers button");
  const idk = e.target.closest(".idk");
  if ((ans && !ans.disabled) || (idk && !idk.disabled)) {
    const ok = ans ? +ans.dataset.i === it.c : false;
    slide.querySelectorAll(".answers button").forEach(b => { b.disabled = true; if (+b.dataset.i === it.c) b.classList.add("right"); });
    slide.querySelector(".idk").disabled = true;
    if (ans && !ok) ans.classList.add("wrong");
    S.answered++; if (ok) S.right++; save();
    slide.querySelector(".feedback").innerHTML =
      (ok ? "✅ <b>Richtig!</b> " : ans ? "❌ <b>Nicht ganz.</b> " : "🤷 <b>Kein Problem, jetzt weißt du es!</b> ") + esc(it.tip);
    const mb = slide.querySelector(".mapbtn"); if (mb) mb.hidden = false;
    if (ok) { try { navigator.vibrate?.(30); } catch {} }
    return;
  }
  if (e.target.closest(".mapbtn")) {
    if (it.countries) showMap({ title: it.countries.map(c => countryByCode(c)?.name).filter(Boolean).join(" & "), countries: it.countries });
    else showMap({ title: it.title, coord: it.coord });
    return;
  }
  const sb = e.target.closest(".save");
  if (sb) {
    const i = S.saved.findIndex(s => s.key === it.key);
    if (i >= 0) S.saved.splice(i, 1);
    else S.saved.push(it.kind === "lesson" ? { key: it.key, kind: "lesson", id: it.id } : it);
    save(); sb.classList.toggle("on", i < 0); sb.textContent = i < 0 ? "🔖" : "📑";
    toast(i < 0 ? "Gemerkt 🔖" : "Entfernt");
    return;
  }
  if (e.target.closest(".share")) {
    const url = it.url || it.link || "";
    const text = `${it.title}\n\n${it.text || it.teaser || ""}${url ? "\n\n" + url : ""}`;
    if (navigator.share) navigator.share({ title: it.title, text }).catch(() => {});
    else navigator.clipboard?.writeText(text).then(() => toast("Kopiert 📋"));
  }
});

// ---------- Navigation ----------
function setTab(tab, cat) {
  mode = tab + (cat || "");
  $$("nav button").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  const explorePage = tab === "explore" && !cat;
  $("#page-explore").classList.toggle("show", explorePage);
  feed.style.display = explorePage ? "none" : "block";
  $("#back").style.display = cat ? "block" : "none";
  $(".logo").style.visibility = cat ? "hidden" : "visible";
  if (tab !== "today") $("#progress").style.display = "none";
  if (tab === "today") renderToday();
  if (tab === "news") renderNews();
  if (tab === "saved") renderSaved();
  if (explorePage) renderExplore();
  if (cat) renderCategory(cat);
}
document.querySelector("nav").addEventListener("click", e => { const b = e.target.closest("button"); if (b) setTab(b.dataset.tab); });
$("#page-explore").addEventListener("click", e => {
  const b = e.target.closest(".cat"); if (!b) return;
  if (b.dataset.cat === "weltkarte") showMap({ world: true, title: "Weltkarte" });
  else setTab("explore", b.dataset.cat);
});
$("#back").addEventListener("click", () => setTab("explore"));

addEventListener("keydown", e => {
  if (["ArrowDown", " ", "PageDown"].includes(e.key)) { e.preventDefault(); feed.scrollBy({ top: feed.clientHeight, behavior: "smooth" }); }
  if (["ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); feed.scrollBy({ top: -feed.clientHeight, behavior: "smooth" }); }
});

// ---------- Start ----------
if (S.lastDone && S.lastDone !== today() && S.lastDone !== yesterday()) { S.streak = 0; save(); }
updateProgress();
ensureData().then(() => setTab("today"));
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
