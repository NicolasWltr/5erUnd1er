// Spiel-Zustandsmaschine (reducer) – identisch für Offline (Client) und Online (Server).
// Alle Regeln laufen hier; die UI (Animation, Auswahl) und der Server (Game-Codes)
// nutzen ausschließlich createGame() und applyAction().

import {
  MIN_BANK, MIN_TAKE_AFTER_FULL_REROLL,
  analyzeSelection, fullTakeAvailable, rollHasScoring, rollDice, fmt,
} from './scoring.js';

/* Zustand:
game = {
  status: 'playing' | 'finished',
  target, round, current, playing: [Spieler-Indizes], endgame,
  players: [{ id?, name, total }],
  turn: {
    player, score, tray: [{dice, points, parts}],
    cycleTaken, fullRolls, rollId, dice, phase
  } | null,
  logs: [String], winner: Spieler-Index | null
}
Phasen: select | decide | hotdice | blitz | done
*/

const name = (game, i) => game.players[i].name;

function addLog(game, text) {
  game.logs.push(text);
  if (game.logs.length > 60) game.logs.shift();
}

function doRoll(game, count, rng) {
  const t = game.turn;
  t.dice = rollDice(count, rng);
  // rollId ist pro Spiel monoton steigend (neue Würfe sind immer größer)
  game.rollSeq = (game.rollSeq || 0) + 1;
  t.rollId = game.rollSeq;
  if (rollHasScoring(t.dice)) {
    t.phase = 'select';
  } else {
    t.phase = 'blitz';
    addLog(game, '⚡ Blitz! ' + name(game, t.player) + ' verliert ' + fmt(t.score) + ' Punkte.');
  }
}

function rollAll(game, rng) {
  const t = game.turn;
  t.fullRolls++;
  t.cycleTaken = 0;
  t.tray = [];
  doRoll(game, 6, rng);
}

function startTurn(game, rng) {
  game.turn = {
    player: game.current,
    score: 0,
    tray: [],
    cycleTaken: 0,
    fullRolls: 0,
    rollId: 0,
    dice: [],
    phase: 'idle',
  };
  addLog(game, '▸ ' + name(game, game.current) + ' ist am Zug.');
  rollAll(game, rng);
}

function gameOver(game, winnerIdx) {
  game.status = 'finished';
  game.winner = winnerIdx;
  addLog(game, '🏆 ' + name(game, winnerIdx) + ' gewinnt das Spiel mit ' + fmt(game.players[winnerIdx].total) + ' Punkten!');
}

function finishRound(game, rng) {
  if (game.endgame) {
    const top = Math.max(...game.playing.map(i => game.players[i].total));
    const leaders = game.playing.filter(i => game.players[i].total === top);
    if (leaders.length === 1) {
      gameOver(game, leaders[0]);
      return;
    }
    game.playing = leaders;
    addLog(game, '⚔️ Gleichstand! Stechen zwischen ' + leaders.map(i => name(game, i)).join(' & ') + '.');
    game.round++;
    game.current = leaders[0];
    startTurn(game, rng);
  } else {
    game.round++;
    game.current = game.playing[0];
    addLog(game, '— Runde ' + game.round + ' —');
    startTurn(game, rng);
  }
}

export function createGame({ players, target, rng = Math.random }) {
  if (!Array.isArray(players) || players.length === 0) throw new Error('Mindestens ein Spieler erforderlich');
  const game = {
    status: 'playing',
    target: Math.max(MIN_BANK, Math.round(target) || 5000),
    round: 1,
    current: 0,
    playing: players.map((_, i) => i),
    endgame: false,
    players: players.map(p => ({ ...p, total: 0 })),
    turn: null,
    logs: [],
    winner: null,
  };
  addLog(game, 'Spielstart · Ziel: ' + fmt(game.target) + ' Punkte');
  startTurn(game, rng);
  return game;
}

// Darf der aktuelle Spieler festschreiben? Liefert { ok, reason }
export function bankEligible(turn) {
  if (!turn) return { ok: false, reason: '' };
  if (turn.score < MIN_BANK) {
    return { ok: false, reason: 'Zum Festschreiben sind mindestens ' + MIN_BANK + ' Punkte im Zug nötig.' };
  }
  if (turn.fullRolls >= 2 && turn.cycleTaken < MIN_TAKE_AFTER_FULL_REROLL) {
    return {
      ok: false,
      reason: 'Nach dem 2. Wurf mit 6 Würfeln musst du mindestens ' + MIN_TAKE_AFTER_FULL_REROLL +
        ' Würfel genommen haben (bisher: ' + turn.cycleTaken + ').',
    };
  }
  return { ok: true, reason: '' };
}

/*
  applyAction(game, action, rng) – action:
    { type: 'confirm', indices: number[] }
    { type: 'bank' }
    { type: 'roll' }      (decide: übrige Würfel / hotdice: alle 6)
    { type: 'next' }      (blitz/done: nächster Spieler)
  Liefert { ok: true } bei Erfolg (game wird verändert) oder { ok: false, error }.
*/
export function applyAction(game, action, rng = Math.random) {
  const t = game.turn;
  if (game.status === 'finished') return { ok: false, error: 'Das Spiel ist bereits beendet.' };
  if (!t) return { ok: false, error: 'Kein aktiver Zug.' };
  const a = action || {};

  if (a.type === 'confirm') {
    if (t.phase !== 'select') return { ok: false, error: 'Ungültiger Zeitpunkt für die Auswahl.' };
    const indices = [...new Set(a.indices || [])].sort((x, y) => x - y);
    if (indices.length === 0) return { ok: false, error: 'Keine Würfel ausgewählt.' };
    if (indices.some(i => i < 0 || i >= t.dice.length)) return { ok: false, error: 'Ungültige Würfel.' };
    const values = indices.map(i => t.dice[i]);
    const res = analyzeSelection(values);
    if (!res.valid || res.score <= 0) {
      return { ok: false, error: 'Ungültige Auswahl – alle gewählten Würfel müssen Punkte geben.' };
    }
    // Pflicht-Vollnahme: Können alle Würfel des Wurfs genutzt werden,
    // müssen auch alle genommen werden (und es folgt der Zwangs-Neuwurf).
    if (fullTakeAvailable(t.dice) && indices.length < t.dice.length) {
      return { ok: false, error: 'Alle Würfel dieses Wurfs können genutzt werden – du musst alle nehmen!' };
    }
    t.score += res.score;
    t.cycleTaken += values.length;
    t.tray.push({ dice: values.slice().sort((x, y) => x - y), points: res.score, parts: res.parts });
    t.dice = t.dice.filter((_, i) => !indices.includes(i));
    if (t.dice.length === 0) {
      t.phase = 'hotdice';
      addLog(game, '🔥 ' + name(game, t.player) + ' hat alle 6 Würfel genommen (+' + fmt(res.score) + ').');
    } else {
      t.phase = 'decide';
    }
    return { ok: true };
  }

  if (a.type === 'bank') {
    if (t.phase !== 'decide') return { ok: false, error: 'Ungültiger Zeitpunkt zum Festschreiben.' };
    const el = bankEligible(t);
    if (!el.ok) return { ok: false, error: el.reason };
    const p = game.players[t.player];
    p.total += t.score;
    addLog(game, '🏦 ' + p.name + ' schreibt ' + fmt(t.score) + ' Punkte fest · Gesamt: ' + fmt(p.total));
    if (!game.endgame && p.total >= game.target) {
      game.endgame = true;
      addLog(game, '🎯 ' + p.name + ' hat das Ziel (' + fmt(game.target) + ') erreicht! Die Runde wird zu Ende gespielt.');
    }
    t.phase = 'done';
    return { ok: true };
  }

  if (a.type === 'roll') {
    if (t.phase === 'hotdice') {
      rollAll(game, rng);
      return { ok: true };
    }
    if (t.phase === 'decide') {
      if (t.dice.length === 0) return { ok: false, error: 'Keine Würfel übrig.' };
      doRoll(game, t.dice.length, rng);
      return { ok: true };
    }
    return { ok: false, error: 'Ungültiger Zeitpunkt zum Würfeln.' };
  }

  if (a.type === 'next') {
    if (t.phase !== 'blitz' && t.phase !== 'done') return { ok: false, error: 'Ungültiger Zeitpunkt für den Spielerwechsel.' };
    const pos = game.playing.indexOf(game.current);
    if (pos + 1 < game.playing.length) {
      game.current = game.playing[pos + 1];
      startTurn(game, rng);
    } else {
      finishRound(game, rng);
    }
    return { ok: true };
  }

  return { ok: false, error: 'Unbekannte Aktion.' };
}
