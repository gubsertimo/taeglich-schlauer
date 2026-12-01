# Täglich schlauer

Lern-App im TikTok-Stil: jeden Tag 6 neue Wissenskarten mit Quiz, danach endlos weiter mit
Wikipedia-Wissen, Länder-Quiz und aktuellen News (20 Minuten, SRF).

- `cards.js` – eigene Lernkarten (hier neue Karten ergänzen)
- `app.js` – App-Logik
- `scripts/update.js` – holt News & Wikipedia-Artikelliste (läuft auf GitHub alle 30 Min.)
- Lokal starten: `node scripts/update.js` und dann `node server.js` → http://localhost:8080
