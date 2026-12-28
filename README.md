# 🎲 5er & 1er – Würfelspiel

Würfelspiel (Farkle-Variante) als npm-Monorepo:

- **Lokal (Hot-Seat):** 1–8 Spieler an einem Gerät.
- **Online:** Games über 5-stellige **Game-Codes** erstellen und beitreten (2–8 Spieler).

**Die gesamte Spiellogik läuft im Backend** (NestJS + Socket.io): Würfeln,
Wertung, Pflicht-Vollnahme, Blitz, Festschreiben, Ziel/Endspiel – alles wird
serverseitig berechnet und pro Zustand als `view` vorberechnet mitgeschickt
(Vorschau-Scores, beste Auswahl, Hinweise). Der React-Client ist reine
Anzeige + Eingabe; Wurf-Animation und Meldungs-Timing sind rein optisch.

Alle Backend-Dienste liegen unter **`/api`**: REST/Health unter `/api/*`
(Health: `/api/health`), Socket.io unter `/api/socket.io`.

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
| `shared/` | Punkte-Engine + Spiel-Zustandsmaschine (`createGame`/`applyAction`) + `computeView()` (UI-Sicht) – als ESM **und** CJS gebaut; wird nur noch vom Server genutzt |
| `client/` | React-App (Vite): reine Anzeige + Eingabe (Menü, Setup, Lobby, Spieltisch, Ende-Screen) |
| `server/` | NestJS-Backend: Socket.io-Gateway (`/game`), autoritative Logik für Online- **und** Lokal-Modus, Lobbys mit Game-Codes, In-Memory-Spiele, statisches Ausliefern von `client/dist` |

## Loslegen

```bash
npm install          # einmalig im Root (installiert alle Workspaces)

# Entwicklung (zwei Terminals):
npm run dev:server   # NestJS auf :3000 (watch)
npm run dev          # Vite-Client auf :5173 (Proxy /api/* → :3000)

# Produktion (ohne Docker):
npm run build        # shared + client + server bauen
npm start            # Server auf :3000, serviert den gebauten Client
```

### Online spielen
1. Host: **„🌐 Online-Spiel erstellen"** → Name + Ziel-Punktzahl → Game-Code (z. B. `CRC9T`)
   und Einladungs-Link (`?code=…`) teilen.
2. Weitere Spieler: Link öffnen oder über **„🔑 Online-Spiel beitreten"** den Code eingeben (2–8 Spieler).
3. Der Host startet das Spiel. Wer dran ist, spielt; alle anderen sehen live zu.
4. Bei Verbindungsproblemen wird die Sitzung per Token automatisch fortgesetzt
   (Seite neu laden genügt). Nach Spielende kann der Host eine **Revanche** starten.

## Deployment (Docker + Caddy)

Der Stack besteht aus zwei Containern: **app** (NestJS, baut Client + Engine im
Image) und **caddy** (Projekt-Einstiegspunkt: Kompression, Sicherheits-Header,
WebSocket-Upgrades).

```bash
docker compose up -d --build        # bauen & starten
docker compose logs -f app          # Log mitverfolgen
```

Der Projekt-Caddy lauscht im Container auf `:80` und wird auf den Host-Port
**`HTTP_PORT` (Standard 8090)** gemappt – das ist der **einzige nach außen
geöffnete Port**; die App ist nur im internen Compose-Netz erreichbar. Der
globale Reverse-Proxy leitet die Domain (z. B. `5erun1er.domain.de`) einfach an
`http://<host>:8090` weiter – TLS terminiert außen, im Projekt-Caddy ist nichts
zu konfigurieren:

```
Browser ──HTTPS──▶ globaler Proxy ──HTTP──▶ Projekt-Caddy (:8090→80) ──▶ app:3000
                                                /            -> React-Client
                                                /api/*        -> REST + Health
                                                /api/socket.io -> WebSocket
```

Health-Check: `GET /api/health` → `{"ok":true,…}` (wird auch vom
Compose-Healthcheck und vom Caddy-`depends_on` genutzt).

Läuft der globale Reverse-Proxy als Container auf demselben Host, kann statt
des Host-Ports auch ein gemeinsames Docker-Netz genutzt werden – siehe
Kommentar am Ende der `docker-compose.yml`.

## Tests

```bash
npm test                              # Unit-Tests der Shared-Engine (19 Checks, inkl. view/Pflicht-Vollnahme)
npm run build                         # TypeScript-/Vite-Builds als Compile-Check
```

E2E (je laufendem Vite-Dev-Server auf :5173 und Server auf :3000).
Für deterministische Würfel läuft der Server für die Offline-E2E mit
`E2E_RIGGED=1` – nur dann akzeptiert er die vorbestimmten Würfel:

```bash
E2E_RIGGED=1 PORT=3000 node server/dist/main.js &   # Server mit E2E-Würfeln

playwright-cli open http://localhost:5173/
playwright-cli run-code --filename=client/e2e/offline.e2e.js   # Lokal: 25 Checks (deterministische Würfel, inkl. Pflicht-Vollnahme)
playwright-cli run-code --filename=client/e2e/online.e2e.js    # Online: 13 Checks (2 Browser-Kontexte, inkl. Animation-Regression)
```

Server-Integrationstest (Socket.io, ohne Browser):

```bash
E2E_RIGGED=1 PORT=3000 node server/dist/main.js &   # oder npm run start -w server &
node server/test/online-flow.mjs      # 28 Checks: Lobby, Start-/Zug-Sperre, Spielende, Resume, Revanche,
                                      # Lokal-Modus (View, Token, E2E-Würfel, Queue-Kontinuität, Dispose)
```
