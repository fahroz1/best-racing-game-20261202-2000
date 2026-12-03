# Senja Circuit — Balapan Pesisir Indonesia

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/fahroz1/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/fahroz1/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Balapan top-down 2D di sirkuit pesisir Indonesia saat senja. 3 lap, 4 mobil,
2 boost pad, drift di tikungan, lawan AI dengan gaya masing-masing.

## Cara main

Buka `game/index.html` lewat server statis apa saja, misal:

```sh
cd game && python3 -m http.server 8080
```

Lalu buka http://localhost:8080 — klik **MULAI BALAPAN** atau tekan Enter.

- **↑ / W** gas, **↓ / S** rem, **← → / A D** belok
- Belok tajam di kecepatan tinggi = drift (jejak ban tertinggal di aspal)
- Keluar trek = melambat di rumput/pasir; pad oranye = boost
- **M** — suara nyala/mati

## Struktur

- `game/track.js` — definisi trek (spline Catmull-Rom), checkpoint, deteksi off-track
- `game/car.js` — fisika mobil pemain (akselerasi, drift, tabrakan, boost)
- `game/rivals.js` — AI rival: ikut racing line, kecepatan berbeda-beda
- `game/render.js` — gambar canvas: trek, mobil, HUD, minimap
- `game/audio.js` — suara mesin/rem/boost via WebAudio (tanpa file aset)
- `game/main.js` — loop game, input, state menu/race/finish
- `game/rng.js` — seeded RNG deterministik untuk screenshot
- `main.ts` — menyalin `game/` + `screenshots/` ke `/output` dan menulis `dossier.json`

Semua suara disintesis (WebAudio), semua grafis digambar di canvas — tanpa
network request sama sekali.
