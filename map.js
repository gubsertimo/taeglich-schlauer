// ============ Karten: "Wo liegt das?" und Weltkarte ============
// Leaflet + Weltkarten-Umrisse werden erst geladen, wenn man eine Karte öffnet.
const countryByCode = code => DATA.countries?.find(c => c.code === code);

let mapLibs, map, mapLayer;
function loadScript(src) { return new Promise((ok, fail) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = fail; document.head.append(s); }); }
function loadMapLibs() {
  return mapLibs ||= (async () => {
    const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"; document.head.append(css);
    await Promise.all([loadScript("https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"), loadScript("https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js")]);
    const topo = await (await fetch("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json")).json();
    const geo = topojson.feature(topo, topo.objects.countries);
    // Ringe, die über die Datumsgrenze springen, auf eine Seite verschieben (sonst Striche quer über die Karte)
    const fixRing = ring => {
      if (ring.some((p, i) => i && Math.abs(p[0] - ring[i - 1][0]) > 180)) ring.forEach(p => { if (p[0] < 0) p[0] += 360; });
    };
    geo.features.forEach(f => {
      const g = f.geometry; if (!g) return;
      if (g.type === "Polygon") g.coordinates.forEach(fixRing);
      if (g.type === "MultiPolygon") g.coordinates.forEach(poly => poly.forEach(fixRing));
    });
    // Umriss -> unser Land (über ISO-Nummer, Kosovo über den Namen)
    const byNum = Object.fromEntries((DATA.countries || []).filter(c => c.num).map(c => [c.num, c]));
    geo.features.forEach(f => { f.country = byNum[f.id] || (f.properties.name === "Kosovo" ? countryByCode("xk") : null); });
    return geo;
  })().catch(e => { mapLibs = null; throw e; });
}

function countryInfoHTML(c) {
  return `<b>${esc(c.name)}</b><br>` +
    (c.capital ? `🏛️ Hauptstadt: ${esc(c.capital)}<br>` : "") +
    (c.continent ? `🌍 Kontinent: ${esc(c.continent)}<br>` : "") +
    (c.pop ? `👥 ca. ${mio(c.pop)} Einwohner` : "");
}

// opts: { title, countries:[codes] } oder { title, coord:[lat,lon] } oder { world:true }
async function showMap(opts) {
  const ov = $("#map-overlay");
  ov.hidden = false;
  $("#map-title").textContent = opts.title || "Weltkarte";
  $("#map-info").innerHTML = opts.world ? "Tippe auf ein Land 👆" : "Lädt Karte …";
  let geo;
  try { geo = await loadMapLibs(); } catch { $("#map-info").textContent = "Karte konnte nicht geladen werden. Bist du online?"; return; }

  if (!map) {
    map = L.map("map", { zoomControl: false, minZoom: 1, maxZoom: 8, attributionControl: true, zoomSnap: .5 });
    map.attributionControl.setPrefix("Natural Earth");
  }
  map.invalidateSize();
  mapLayer?.remove();

  const hi = new Set(opts.countries || []);
  const color = "#06b6d4";
  mapLayer = L.layerGroup().addTo(map);
  let selected;
  const layer = L.geoJSON(geo, {
    style: f => hi.has(f.country?.code)
      ? { color, weight: 2, fillColor: color, fillOpacity: .55 }
      : { color: "#0b0b10", weight: .6, fillColor: "#3a3f4e", fillOpacity: 1 },
    onEachFeature: (f, l) => {
      if (!f.country) return;
      l.on("click", () => {
        if (!opts.world && !hi.has(f.country.code)) return;
        if (selected && selected !== l) layer.resetStyle(selected);
        selected = l; l.setStyle({ color: "#facc15", weight: 2, fillColor: "#facc15", fillOpacity: .5 });
        $("#map-info").innerHTML = countryInfoHTML(f.country);
      });
    },
  }).addTo(mapLayer);

  if (opts.world) { map.setView([25, 10], 2); return; }

  if (hi.size) {
    // markierte Länder: Umriss, plus Punkt (für winzige Länder, die man sonst nicht sieht)
    const cs = [...hi].map(countryByCode).filter(Boolean);
    cs.forEach(c => c.coord && L.circleMarker(c.coord, { radius: 6, color: "#fff", weight: 2, fillColor: color, fillOpacity: 1 })
      .bindTooltip(c.name, { permanent: true, direction: "top", offset: [0, -6], className: "map-label" }).addTo(mapLayer));
    $("#map-info").innerHTML = cs.map(countryInfoHTML).join("<hr>");
    const b = L.latLngBounds([]);
    layer.eachLayer(l => hi.has(l.feature.country?.code) && b.extend(l.getBounds()));
    cs.forEach(c => c.coord && b.extend(c.coord));
    // Länder über die Datumsgrenze (z. B. Russland) nicht über die ganze Welt zoomen
    if (b.isValid() && b.getEast() - b.getWest() < 200) {
      // etwas rauszoomen, damit man die Nachbarländer und den Kontinent sieht
      map.fitBounds(b, { padding: [40, 40], maxZoom: 6, animate: false });
      map.setView(b.getCenter(), Math.min(map.getZoom() - 1.5, 4), { animate: false });
    } else map.setView(cs[0]?.coord || [20, 0], 2, { animate: false });
  } else if (opts.coord) {
    L.circleMarker(opts.coord, { radius: 8, color: "#fff", weight: 2, fillColor: "#ec4899", fillOpacity: 1 })
      .bindTooltip(esc(opts.title), { permanent: true, direction: "top", offset: [0, -8], className: "map-label" }).addTo(mapLayer);
    map.setView(opts.coord, 5);
    $("#map-info").innerHTML = `📍 ${esc(opts.title)}`;
  }
}

$("#map-close").addEventListener("click", () => { $("#map-overlay").hidden = true; });
$("#map-zoomout").addEventListener("click", () => map && map.setView([25, 10], 2));
