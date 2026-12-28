# 🎲 5er & 1er – Würfelspiel

Würfelspiel (Farkle-Variante) als npm-Monorepo:

- **Offline (Hot-Seat):** 1–8 Spieler an einem Gerät – läuft komplett im Browser.
- **Online:** Games über 5-stellige **Game-Codes** erstellen und beitreten –
  NestJS-Backend mit Socket.io, autoritative Spiellogik auf dem Server.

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
   **Pflicht-Vollnahme:** Können alle gewürfelten Würfel genutzt werden
   (z. B. 1, 1, 5), müssen auch alle genommen werden – Teilwahlen sind dann verboten.
3. Mit den übrigen Würfeln wird **erneut gewürfelt** – beliebig oft.
4. Bringt ein Wurf keine Punkte → **Blitz** ⚡: Der Zug endet, alle Zug-Punkte sind verloren.
5. Wurden **alle 6 Würfel** genommen, muss zwingend wieder mit allen 6 weitergewürfelt werden.
6. **Festschreiben** ab **350 Punkten** im Zug.
7. Wurden die 6 Würfel zum **zweiten Mal** geworfen (nach einem Vollbild), kann nur
   festgeschrieben werden, wenn aus diesem Wurf **mindestens 3 Würfel** genommen wurden.
8. Wer als Erster die **Ziel-Punktzahl** erreicht, gewinnt – die Runde wird aber noch
   zu Ende gespielt (alle bekommen gleich viele Züge). Bei Gleichstand: **Stechen**.

## Projektstruktur (npm-Workspaces)

| Workspace | Inhalt |
|---|---|
| `shared/` | Punkte-Engine + Spiel-Zustandsmaschine (`createGame`/`applyAction`) – identisch für Client und Server, als ESM **und** CJS gebaut |
| `client/` | React-App (Vite): Menü, Offline-Setup, Lobby, Spieltisch, Ende-Screen |
| `server/` | NestJS-Backend: Socket.io-Gateway (`/game`), Lobbys mit Game-Codes, In-Memory-Spiele, statisches Ausliefern von `client/dist` |

## Loslegen

```bash
npm install          # einmalig im Root (installiert alle Workspaces)

# Entwicklung (zwei Terminals):
npm run dev:server   # NestJS auf :3000 (watch)
npm run dev          # Vite-Client auf :5173 (Proxy /socket.io → :3000)

# Produktion:
npm run build        # client + server bauen
npm start            # Server auf :3000, serviert den gebauten Client
```

### Online spielen
1. Host: **„🌐 Online-Spiel erstellen"** → Name + Ziel-Punktzahl → Game-Code (z. B. `CRC9T`)
   und Einladungs-Link (`?code=…`) teilen.
2. Weitere Spieler: Link öffnen oder über **„🔑 Online-Spiel beitreten"** den Code eingeben (2–8 Spieler).
3. Der Host startet das Spiel. Wer dran ist, spielt; alle anderen sehen live zu.
4. Bei Verbindungsproblemen wird die Sitzung per Token automatisch fortgesetzt
   (Seite neu laden genügt). Nach Spielende kann der Host eine **Revanche** starten.

## Tests

```bash
npm test                              # Unit-Tests der Shared-Engine (13 Checks, inkl. Pflicht-Vollnahme)
npm run build                         # TypeScript-/Vite-Builds als Compile-Check
```

E2E (je laufendem Vite-Dev-Server auf :5173 und Server auf :3000):

```bash
playwright-cli open http://localhost:5173/
playwright-cli run-code --filename=client/e2e/offline.e2e.js   # Offline: 25 Checks (deterministische Würfel, inkl. Pflicht-Vollnahme)
playwright-cli run-code --filename=client/e2e/online.e2e.js    # Online: 13 Checks (2 Browser-Kontexte, inkl. Animation-Regression)
```

Server-Integrationstest (Socket.io, ohne Browser):

```bash
npm run start -w server &             # Server auf :3000
node server/test/online-flow.mjs      # 12 Checks: Lobby, Start-Sperre, Zug-Sperre, Spielende, Resume, Revanche
```
