// Test der Punkte-Engine (extrahiert den Kopf von game.js ohne DOM-Code)
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/game.js', 'utf8');
const head = src.split('/* ---------- Zustand')[0].replace("'use strict';", '');
eval(head);

let fails = 0;
function eq(actual, expected, label) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) { fails++; console.log('FAIL', label, '=>', JSON.stringify(actual), 'erwartet', JSON.stringify(expected)); }
  else console.log('ok  ', label);
}

eq(analyzeSelection([1]).score, 100, 'einzelne 1 = 100');
eq(analyzeSelection([5]).score, 50, 'einzelne 5 = 50');
eq(analyzeSelection([2]).valid, false, 'einzelne 2 ungueltig');
eq(analyzeSelection([1, 2]).valid, false, '1+2 ungueltig');
eq(analyzeSelection([1, 1]).score, 200, 'zwei 1er = 200');
eq(analyzeSelection([5, 5]).score, 100, 'zwei 5er = 100');
eq(analyzeSelection([3, 3, 3]).score, 300, '3x3er = 300');
eq(analyzeSelection([5, 5, 5]).score, 500, '3x5er = 500');
eq(analyzeSelection([6, 6, 6]).score, 600, '3x6er = 600');
eq(analyzeSelection([5, 5, 5, 5]).score, 5000, '4x5er = 5000');
eq(analyzeSelection([5, 5, 5, 5, 5]).score, 50000, '5x5er = 50000');
eq(analyzeSelection([5, 5, 5, 5, 5, 5]).score, 500000, '6x5er = 500000');
eq(analyzeSelection([1, 1, 1]).score, 1000, '3x1er = 1000');
eq(analyzeSelection([1, 1, 1, 1]).score, 10000, '4x1er = 10000');
eq(analyzeSelection([1, 1, 1, 1, 1]).score, 100000, '5x1er = 100000');
eq(analyzeSelection([1, 1, 1, 1, 1, 1]).score, 1000000, '6x1er = 1000000');
eq(analyzeSelection([1, 2, 3, 4, 5, 6]).score, 2000, 'Strasse = 2000');
eq(analyzeSelection([1, 2, 3, 4, 5]).valid, false, '5 Wuerfel keine Strasse');
eq(analyzeSelection([1, 1, 5]).score, 250, '1,1,5 = 250');
eq(analyzeSelection([1, 5, 5]).score, 200, '1,5,5 = 200');
eq(analyzeSelection([1, 1, 1, 5]).score, 1050, '3x1er + 5 = 1050');
eq(analyzeSelection([3, 3, 3, 5]).score, 350, '3x3er + 5 = 350');
eq(analyzeSelection([2, 2, 5, 5, 5]).score, 0, '3x5er + zwei 2er = ungueltig (0)');
eq(analyzeSelection([2, 2, 5, 5, 5]).valid, false, '2,2,5,5,5 ungueltig (2er zaehlen nicht)');
eq(analyzeSelection([2, 2, 2, 5, 5, 5]).score, 700, '3x2er + 3x5er = 700');
eq(analyzeSelection([4, 4, 4, 4]).score, 4000, '4x4er = 4000');
eq(analyzeSelection([1, 1, 1, 1, 5, 5]).score, 10000 + 100, '4x1er + 2x5er = 10100');
eq(analyzeSelection([]).valid, false, 'leere Auswahl');

eq(rollHasScoring([2, 3, 4, 6, 2, 3]), false, 'kein Punkte-Wurf -> Blitz');
eq(rollHasScoring([2, 2, 2, 3, 4, 6]), true, 'Drilling gibt Punkte');
eq(rollHasScoring([1, 2, 3, 4, 6, 6]), true, 'eine 1 gibt Punkte');
eq(rollHasScoring([2, 3, 4, 5, 6, 6]), true, 'eine 5 gibt Punkte');
eq(rollHasScoring([1, 2, 3, 4, 5, 6]), true, 'Strasse gibt Punkte');

// bestTakeIndices
function faces(dice, idx) { return idx.map(i => dice[i]).sort((a, b) => a - b); }
eq(faces([1, 2, 3, 4, 5, 6], bestTakeIndices([1, 2, 3, 4, 5, 6])), [1, 2, 3, 4, 5, 6], 'Auto: Strasse komplett');
eq(faces([2, 2, 2, 3, 4, 4], bestTakeIndices([2, 2, 2, 3, 4, 4])), [2, 2, 2], 'Auto: nur Drilling');
eq(faces([1, 5, 3, 3, 3, 6], bestTakeIndices([1, 5, 3, 3, 3, 6])), [1, 3, 3, 3, 5], 'Auto: Drilling + 1 + 5');
eq(faces([5, 5, 5, 5, 2, 2], bestTakeIndices([5, 5, 5, 5, 2, 2])), [5, 5, 5, 5], 'Auto: 4x5er');
eq(bestTakeIndices([2, 3, 4, 6, 2, 3]).length, 0, 'Auto: Blitz-Wurf -> nichts');

console.log(fails === 0 ? '\nALLE TESTS BESTANDEN ✔' : '\n' + fails + ' FEHLGESCHLAGEN ✘');
process.exit(fails === 0 ? 0 : 1);
