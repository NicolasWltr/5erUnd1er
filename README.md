# 🎲 5er & 1er – Würfelspiel

Lokales Multiplayer-Würfelspiel (Pass-and-Play) als statische Website.
Keine Installation, keine Abhängigkeiten – einfach `index.html` im Browser öffnen
(oder z. B. `python3 -m http.server` starten).

## Spielregeln

### Punkte
| Wurf | Punkte |
|---|---|
| einzelne 1 | 100 |
| einzelne 5 | 50 |
| 3× 2er/3er/4er | 200/300/400 |
| 3× 5er | 500 |
| 3× 6er | 600 |
| 4× 5er | 5.000 |
| 5× 5er | 50.000 |
| 6× 5er | 500.000 |
| 3× 1er | 1.000 |
| 4× 1er | 10.000 |
| 5× 1er | 100.000 |
| 6× 1er | 1.000.000 |
| Straße 1–6 | 2.000 |

Jeder weitere gleiche Würfel **verzehnfacht** den Wert. Bei **1ern** ist es immer
das Zehnfache des normalen Schemas (deshalb 3× 1er = 1.000).

### Ablauf
1. Alle **6 Würfel** werden geworfen.
2. Der Spieler wählt Würfel zum **Behalten** aus – nur Würfel, die Punkte geben,
   dürfen genommen werden, und alle gewählten Würfel müssen in der Wertung aufgehen
   (Live-Vorschau mit Aufschlüsselung, plus „Beste Auswahl“-Hilfe).
3. Mit den übrigen Würfeln wird **erneut gewürfelt** – beliebig oft.
4. Bringt ein Wurf keine Punkte → **Blitz** ⚡: Der Zug endet, alle Zug-Punkte sind verloren.
5. Wurden **alle 6 Würfel** genommen, muss zwingend wieder mit allen 6 weitergewürfelt werden.
6. **Festschreiben** ab **350 Punkten** im Zug.
7. Wurden die 6 Würfel zum **zweiten Mal** geworfen (nach einem Vollbild), kann nur
   festgeschrieben werden, wenn aus diesem Wurf **mindestens 3 Würfel** genommen wurden.
8. Wer als Erster die **Ziel-Punktzahl** erreicht, gewinnt – die Runde wird aber noch
   zu Ende gespielt (alle bekommen gleich viele Züge). Bei Gleichstand: **Stechen**.

## Bedienung
- **Ziel-Punktzahl** frei wählbar (Standard 5.000, Presets für 2.000/5.000/10.000).
- **1–8 Spieler** mit eigenen Namen, local auf einem Gerät (Hot-Seat).
- Spielstand, Verlauf (Log) und Fortschrittsbalken werden live angezeigt.

## Dateien
- `index.html` – Struktur
- `style.css` – Optik (grüner Spieltisch, responsive)
- `game.js` – komplette Spiellogik

## Tests
- `node test-scoring.js` – testet die Punkte-Engine (38 Checks).
- `e2e-test.js` – Playwright-E2E (läuft mit `playwright-cli run-code --filename=e2e-test.js`
  bei laufendem Lokalserver auf Port 8734): kompletter Spielablauf mit gesteuerten Würfeln,
  inkl. Blitz, Vollbild, 3-Würfel-Regel und Sieg.
