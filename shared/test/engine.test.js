import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, bankEligible } from '../src/index.js';

// Deterministischer Zufall: liefert die Würfel der Liste, danach immer 6
const rngWith = faces => {
  const q = faces.slice();
  return () => (q.length ? (q.shift() - 0.5) / 6 : 0.99);
};

test('Spielfluss: confirm, bank, Endgame, Blitz, Sieg', () => {
  const rng = rngWith([5, 5, 5, 2, 3, 4, 2, 3, 4, 6, 2, 3]);
  const g = createGame({ players: [{ name: 'A' }, { name: 'B' }], target: 500, rng });
  assert.equal(g.status, 'playing');
  assert.equal(g.round, 1);
  assert.equal(g.current, 0);
  assert.equal(g.turn.phase, 'select');
  assert.deepEqual(g.turn.dice, [5, 5, 5, 2, 3, 4]);

  let r = applyAction(g, { type: 'confirm', indices: [0, 1, 2] }, rng);
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(g.turn.score, 500);
  assert.equal(g.turn.cycleTaken, 3);
  assert.equal(g.turn.dice.length, 3);
  assert.equal(g.turn.phase, 'decide');
  assert.ok(bankEligible(g.turn).ok);

  r = applyAction(g, { type: 'bank' }, rng);
  assert.ok(r.ok);
  assert.equal(g.players[0].total, 500);
  assert.ok(g.endgame);
  assert.equal(g.turn.phase, 'done');

  r = applyAction(g, { type: 'next' }, rng);
  assert.ok(r.ok);
  assert.equal(g.current, 1);
  assert.equal(g.turn.phase, 'blitz');
  assert.equal(g.players[1].total, 0);

  r = applyAction(g, { type: 'next' }, rng);
  assert.ok(r.ok);
  assert.equal(g.status, 'finished');
  assert.equal(g.winner, 0);

  assert.equal(applyAction(g, { type: 'roll' }, rng).ok, false);
});

test('Ungültige Aktionen werden abgelehnt', () => {
  const rng = rngWith([5, 5, 5, 2, 3, 4]);
  const g = createGame({ players: [{ name: 'A' }, { name: 'B' }], target: 5000, rng });

  assert.equal(applyAction(g, { type: 'confirm', indices: [3] }, rng).ok, false); // 2er allein
  assert.equal(applyAction(g, { type: 'confirm', indices: [] }, rng).ok, false);
  assert.equal(applyAction(g, { type: 'roll' }, rng).ok, false);                 // falsche Phase
  assert.equal(applyAction(g, { type: 'bank' }, rng).ok, false);                 // falsche Phase
  assert.equal(applyAction(g, { type: 'unknown' }, rng).ok, false);

  assert.ok(applyAction(g, { type: 'confirm', indices: [0] }, rng).ok);          // einzelne 5 = 50
  assert.equal(g.turn.score, 50);
  const bank = applyAction(g, { type: 'bank' }, rng);                            // < 350
  assert.equal(bank.ok, false);
  assert.ok(bank.error.length > 0);
});

test('Vollbild, Zwangs-Neuwurf, 3-Würfel-Regel', () => {
  const rng = rngWith([1, 2, 3, 4, 5, 6, 3, 3, 3, 1, 2, 4, 5, 5, 5, 3, 3]);
  const g = createGame({ players: [{ name: 'A' }, { name: 'B' }], target: 3000, rng });
  assert.deepEqual(g.turn.dice, [1, 2, 3, 4, 5, 6]);

  let r = applyAction(g, { type: 'confirm', indices: [0, 1, 2, 3, 4, 5] }, rng); // Straße
  assert.ok(r.ok);
  assert.equal(g.turn.score, 2000);
  assert.equal(g.turn.phase, 'hotdice');

  r = applyAction(g, { type: 'roll' }, rng); // Zwangs-Neuwurf mit 6 Würfeln
  assert.ok(r.ok);
  assert.equal(g.turn.fullRolls, 2);
  assert.equal(g.turn.cycleTaken, 0);
  assert.deepEqual(g.turn.dice, [3, 3, 3, 1, 2, 4]);

  r = applyAction(g, { type: 'confirm', indices: [3] }, rng); // nur die 1
  assert.ok(r.ok);
  assert.equal(g.turn.score, 2100);
  assert.equal(g.turn.cycleTaken, 1);
  assert.equal(g.turn.phase, 'decide');
  assert.equal(bankEligible(g.turn).ok, false);               // 3-Würfel-Regel
  assert.equal(applyAction(g, { type: 'bank' }, rng).ok, false);

  r = applyAction(g, { type: 'roll' }, rng); // 5 Würfel übrig
  assert.ok(r.ok);
  assert.deepEqual(g.turn.dice, [5, 5, 5, 3, 3]);

  r = applyAction(g, { type: 'confirm', indices: [0, 1, 2] }, rng); // nur die 5er
  assert.ok(r.ok);
  assert.equal(g.turn.score, 2600);
  assert.equal(g.turn.cycleTaken, 4);
  assert.equal(g.turn.dice.length, 2);
  assert.ok(bankEligible(g.turn).ok);
});

test('Gleichstand -> Stechen -> Sieger', () => {
  const rng = rngWith([
    5, 5, 5, 2, 3, 4,  // P0 R1
    5, 5, 5, 2, 3, 4,  // P1 R1
    1, 1, 1, 2, 3, 4,  // P0 Stechen
    2, 3, 4, 6, 2, 3,  // P1 Stechen: Blitz
  ]);
  const g = createGame({ players: [{ name: 'A' }, { name: 'B' }], target: 500, rng });

  applyAction(g, { type: 'confirm', indices: [0, 1, 2] }, rng);
  applyAction(g, { type: 'bank' }, rng);
  applyAction(g, { type: 'next' }, rng);
  applyAction(g, { type: 'confirm', indices: [0, 1, 2] }, rng);
  applyAction(g, { type: 'bank' }, rng);
  assert.equal(g.players[0].total, 500);
  assert.equal(g.players[1].total, 500);

  applyAction(g, { type: 'next' }, rng); // Rundenende -> Gleichstand
  assert.equal(g.round, 2);
  assert.equal(g.current, 0);
  assert.deepEqual(g.playing, [0, 1]);
  assert.equal(g.status, 'playing');

  applyAction(g, { type: 'confirm', indices: [0, 1, 2] }, rng); // 3x 1er = 1000
  applyAction(g, { type: 'bank' }, rng);
  assert.equal(g.players[0].total, 1500);
  applyAction(g, { type: 'next' }, rng); // P1 blitzt
  assert.equal(g.turn.phase, 'blitz');
  applyAction(g, { type: 'next' }, rng); // Stechen entscheiden
  assert.equal(g.status, 'finished');
  assert.equal(g.winner, 0);
});
