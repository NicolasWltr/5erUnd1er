// Spiel-Sicht für die reine Anzeige: Der Server berechnet mit computeView() alles
// an Regelwissen, das die UI zum Rendern braucht (Vorschau-Scores, beste Auswahl,
// Pflicht-Vollnahme, Festschreiben-Hinweis, Statusmeldung, Weiter-Label).
// Der Client enthält dadurch keinerlei Spiellogik – er zeigt an und schickt Eingaben.

import { analyzeSelection, bestTakeIndices, fullTakeAvailable, fmt } from './scoring.js';
import { bankEligible } from './engine.js';

// Button-Text für den Spielerwechsel (aus GameScreen hierher verschoben)
export function nextPlayerLabel(game) {
  const playing = game.playing;
  const pos = playing.indexOf(game.current);
  if (pos + 1 < playing.length) return game.players[playing[pos + 1]].name + ' ist dran';
  if (game.endgame) {
    const top = Math.max(...playing.map(i => game.players[i].total));
    const leaders = playing.filter(i => game.players[i].total === top);
    if (leaders.length === 1) return 'Siegerehrung 🏆';
    return 'Stechen: ' + game.players[leaders[0]].name + ' ist dran';
  }
  return 'Runde ' + (game.round + 1) + ': ' + game.players[playing[0]].name + ' ist dran';
}

// Statusmeldung je Zustand (WANN sie erscheint – nach der Wurf-Animation – regelt der Client)
export function messageFor(game) {
  if (!game || game.status !== 'playing' || !game.turn) return null;
  const t = game.turn;
  switch (t.phase) {
    case 'select':
      if (t.dice.length === 6 && t.fullRolls > 1) {
        return { text: 'Neuer 6er-Wurf – Festschreiben nun erst mit mindestens 3 genommenen Würfeln.', type: 'info' };
      }
      return { text: 'Wähle Würfel zum Behalten aus.', type: 'info' };
    case 'decide':
      return null;
    case 'hotdice':
      return { text: 'Alle 6 Würfel genommen! Es geht zwingend weiter – neuer Wurf mit allen 6 Würfeln.', type: 'info' };
    case 'blitz':
      return { text: '⚡ Blitz! Kein Wurf bringt Punkte – der Zug endet ohne Punkte.', type: 'bad' };
    case 'done':
      return { text: 'Festgeschrieben: +' + fmt(t.score) + ' Punkte', type: 'good' };
    default:
      return null;
  }
}

const EMPTY_VIEW = {
  nextLabel: '',
  bestTake: [],
  fullTake: false,
  bank: { ok: false, reason: '' },
  message: null,
  previews: null,
};

// Alle Teilmengen-Vorschauen eines Wurfs (Schlüssel: aufsteigende Indizes, z. B. "0,2,4")
function previewsFor(dice) {
  const previews = {};
  const n = dice.length;
  for (let mask = 1; mask < (1 << n); mask++) {
    const indices = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) indices.push(i);
    const res = analyzeSelection(indices.map(i => dice[i]));
    if (res.valid && res.score > 0) {
      previews[indices.join(',')] = { valid: true, score: res.score, parts: res.parts };
    } else {
      previews[indices.join(',')] = { valid: false, score: 0, parts: [] };
    }
  }
  return previews;
}

// Komplette UI-Sicht auf ein Spiel (vom Server mit jedem Zustand mitgeschickt)
export function computeView(game) {
  if (!game || game.status !== 'playing' || !game.turn) return { ...EMPTY_VIEW };
  const t = game.turn;
  const select = t.phase === 'select';
  return {
    nextLabel: nextPlayerLabel(game),
    bestTake: select ? bestTakeIndices(t.dice) : [],
    fullTake: select ? fullTakeAvailable(t.dice) : false,
    bank: t.phase === 'decide' ? bankEligible(t) : { ok: false, reason: '' },
    message: messageFor(game),
    previews: select ? previewsFor(t.dice) : null,
  };
}
