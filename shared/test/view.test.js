import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, computeView, messageFor, nextPlayerLabel } from '../src/index.js';

const rngWith = faces => {
  const q = faces.slice();
  return () => (q.length ? (q.shift() - 0.5) / 6 : 0.99);
};

test('computeView: Select-Phase mit Vorschau-Tabelle', () => {
  const rng = rngWith([5, 5, 5, 2, 3, 4]);
  const g = createGame({ players: [{ name: 'A' }, { name: 'B' }], target: 5000, rng });
  const v = computeView(g);

  assert.deepEqual(v.bestTake, [0, 1, 2]);
  assert.equal(v.fullTake, false); // 2, 3, 4 nicht nutzbar -> keine Pflicht-Vollnahme
  assert.equal(v.bank.ok, false);
  assert.equal(v.message.text, 'Wähle Würfel zum Behalten aus.');

  // Vorschauen: alle Teilmengen (2^6 - 1 = 63 Einträge)
  assert.equal(Object.keys(v.previews).length, 63);
  assert.deepEqual(v.previews['0,1,2'], { valid: true, score: 500, parts: v.previews['0,1,2'].parts });
  assert.equal(v.previews['0,1,2'].score, 500);
  assert.equal(v.previews['0'].score, 50);          // einzelne 5
  assert.equal(v.previews['0,3'].valid, false);      // 5 + 2 geht nicht auf
  assert.equal(v.previews['0,1,2,3,4,5'].valid, false);
  assert.ok(v.previews['0,1,2'].parts[0].label.includes('5er'));
});

test('computeView: Pflicht-Vollnahme erkannt, Teilwahl-Vorschau trotzdem bewertet', () => {
  const rng = rngWith([1, 5, 1, 5, 1, 5]);
  const g = createGame({ players: [{ name: 'A' }, { name: 'B' }], target: 5000, rng });
  const v = computeView(g);
  assert.equal(v.fullTake, true);
  assert.deepEqual(v.bestTake, [0, 1, 2, 3, 4, 5]);
  assert.equal(v.previews['0,1,2,3,4,5'].score, 1500);
  assert.equal(v.previews['0'].score, 100); // Vorschau ja, Bestätigen nein (Regel: UI sperrt)
});

test('computeView: Decide -> Bank-Hinweis, Hotdice/Blitz/Done -> Meldungen', () => {
  const rng = rngWith([5, 5, 5, 2, 3, 4, 1, 1, 5]);
  const g = createGame({ players: [{ name: 'A' }, { name: 'B' }], target: 5000, rng });
  assert.ok(applyAction(g, { type: 'confirm', indices: [0, 1, 2] }, rng).ok);

  let v = computeView(g); // decide
  assert.equal(v.bank.ok, true);
  assert.equal(v.bank.reason, '');
  assert.equal(v.message, null);
  assert.equal(v.previews, null);

  assert.ok(applyAction(g, { type: 'roll' }, rng).ok); // 3 Würfel: 1, 1, 5 -> Pflicht-Vollnahme
  v = computeView(g);
  assert.equal(v.fullTake, true);
  assert.equal(v.previews['0,1,2'].score, 250);

  assert.ok(applyAction(g, { type: 'confirm', indices: [0, 1, 2] }, rng).ok); // -> hotdice
  v = computeView(g);
  assert.ok(v.message.text.includes('Alle 6 Würfel genommen'));

  assert.ok(applyAction(g, { type: 'roll' }, rng).ok); // Queue leer -> immer 6
  if (g.turn.phase === 'blitz') {
    v = computeView(g);
    assert.ok(v.message.text.includes('Blitz'));
  }
});

test('computeView: 3-Würfel-Regel als Bank-Sperre mit Begründung', () => {
  const rng = rngWith([1, 2, 3, 4, 5, 6, 3, 3, 3, 1, 2, 4]);
  const g = createGame({ players: [{ name: 'A' }, { name: 'B' }], target: 5000, rng });
  assert.ok(applyAction(g, { type: 'confirm', indices: [0, 1, 2, 3, 4, 5] }, rng).ok); // Straße -> hotdice
  assert.ok(applyAction(g, { type: 'roll' }, rng).ok); // Zwangs-Neuwurf: 3,3,3,1,2,4
  let v = computeView(g); // select mit 6 Würfeln nach Vollbild
  assert.equal(v.message.text.includes('Neuer 6er-Wurf'), true);
  assert.ok(applyAction(g, { type: 'confirm', indices: [3] }, rng).ok); // nur die 1

  v = computeView(g); // decide, aber 3-Würfel-Regel verletzt
  assert.equal(v.bank.ok, false);
  assert.ok(v.bank.reason.includes('mindestens 3'));
  assert.equal(v.message, null); // Decide räumt die Meldung weg (wie bisher)
});

test('computeView: Done -> Festgeschrieben-Meldung; Ende -> leere Sicht', () => {
  const rng = rngWith([5, 5, 5, 2, 3, 4, 2, 3, 4, 6, 2, 3]);
  const g = createGame({ players: [{ name: 'A' }, { name: 'B' }], target: 500, rng });
  assert.ok(applyAction(g, { type: 'confirm', indices: [0, 1, 2] }, rng).ok);
  assert.ok(applyAction(g, { type: 'bank' }, rng).ok);
  assert.equal(computeView(g).message.text, 'Festgeschrieben: +500 Punkte');

  assert.ok(applyAction(g, { type: 'next' }, rng).ok); // B blitzt
  assert.ok(applyAction(g, { type: 'next' }, rng).ok); // Ende
  assert.equal(g.status, 'finished');
  const v = computeView(g);
  assert.equal(v.message, null);
  assert.equal(v.previews, null);
  assert.deepEqual(v.bestTake, []);
});

test('nextPlayerLabel: Runde, Stechen, Siegerehrung', () => {
  const rng = rngWith([5, 5, 5, 2, 3, 4, 2, 3, 4, 6, 2, 3]);
  const g = createGame({ players: [{ name: 'A' }, { name: 'B' }], target: 500, rng });
  assert.ok(applyAction(g, { type: 'confirm', indices: [0, 1, 2] }, rng).ok);
  assert.ok(applyAction(g, { type: 'bank' }, rng).ok);
  assert.equal(nextPlayerLabel(g), 'B ist dran');
  assert.ok(applyAction(g, { type: 'next' }, rng).ok);
  assert.ok(g.endgame);
  assert.equal(nextPlayerLabel(g), 'Siegerehrung 🏆');
  assert.equal(messageFor(g).text.includes('Blitz'), true);
});
