import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSelection, rollHasScoring, bestTakeIndices, comboPoints,
} from '../src/index.js';

test('Einzelne Würfel', () => {
  assert.equal(analyzeSelection([1]).score, 100);
  assert.equal(analyzeSelection([5]).score, 50);
  assert.equal(analyzeSelection([2]).valid, false);
  assert.equal(analyzeSelection([1, 2]).valid, false);
  assert.equal(analyzeSelection([1, 1]).score, 200);
  assert.equal(analyzeSelection([5, 5]).score, 100);
});

test('Mehrfache', () => {
  assert.equal(analyzeSelection([3, 3, 3]).score, 300);
  assert.equal(analyzeSelection([5, 5, 5]).score, 500);
  assert.equal(analyzeSelection([6, 6, 6]).score, 600);
  assert.equal(analyzeSelection([5, 5, 5, 5]).score, 5000);
  assert.equal(analyzeSelection([5, 5, 5, 5, 5]).score, 50000);
  assert.equal(analyzeSelection([5, 5, 5, 5, 5, 5]).score, 500000);
  assert.equal(analyzeSelection([4, 4, 4, 4]).score, 4000);
  assert.equal(comboPoints(6, 5), 60000);
});

test('1er-Ausnahme (zehnfaches Schema)', () => {
  assert.equal(analyzeSelection([1, 1, 1]).score, 1000);
  assert.equal(analyzeSelection([1, 1, 1, 1]).score, 10000);
  assert.equal(analyzeSelection([1, 1, 1, 1, 1]).score, 100000);
  assert.equal(analyzeSelection([1, 1, 1, 1, 1, 1]).score, 1000000);
});

test('Straße und Mischungen', () => {
  assert.equal(analyzeSelection([1, 2, 3, 4, 5, 6]).score, 2000);
  assert.equal(analyzeSelection([1, 2, 3, 4, 5]).valid, false);
  assert.equal(analyzeSelection([1, 1, 5]).score, 250);
  assert.equal(analyzeSelection([1, 1, 1, 5]).score, 1050);
  assert.equal(analyzeSelection([3, 3, 3, 5]).score, 350);
  assert.equal(analyzeSelection([2, 2, 5, 5, 5]).valid, false);
  assert.equal(analyzeSelection([2, 2, 2, 5, 5, 5]).score, 700);
  assert.equal(analyzeSelection([1, 1, 1, 1, 5, 5]).score, 10100);
  assert.equal(analyzeSelection([]).valid, false);
});

test('Blitz-Erkennung', () => {
  assert.equal(rollHasScoring([2, 3, 4, 6, 2, 3]), false);
  assert.equal(rollHasScoring([2, 2, 2, 3, 4, 6]), true);
  assert.equal(rollHasScoring([1, 2, 3, 4, 6, 6]), true);
  assert.equal(rollHasScoring([1, 2, 3, 4, 5, 6]), true);
});

test('Beste Auswahl', () => {
  const faces = (dice, idx) => idx.map(i => dice[i]).sort((a, b) => a - b);
  assert.deepEqual(faces([1, 2, 3, 4, 5, 6], bestTakeIndices([1, 2, 3, 4, 5, 6])), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(faces([2, 2, 2, 3, 4, 4], bestTakeIndices([2, 2, 2, 3, 4, 4])), [2, 2, 2]);
  assert.deepEqual(faces([1, 5, 3, 3, 3, 6], bestTakeIndices([1, 5, 3, 3, 3, 6])), [1, 3, 3, 3, 5]);
  assert.deepEqual(bestTakeIndices([2, 3, 4, 6, 2, 3]), []);
});
