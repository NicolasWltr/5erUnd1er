'use strict';

/* ============================================================
   5er & 1er – lokales Multiplayer-Würfelspiel
   ============================================================ */

/* ---------- Konstanten ---------- */
const MIN_BANK = 350;              // Mindestpunktzahl zum Festschreiben
const STRAIGHT_POINTS = 2000;      // Straße 1–6
const MIN_TAKE_AFTER_FULL_REROLL = 3; // Nach dem 2. Mal "6 Würfel" mind. 3 Würfel nehmen
const ROLL_ANIMATION_MS = 750;
const SINGLE_POINTS = { 1: 100, 5: 50 };

/* ---------- Punkte-Engine ---------- */

// Wert eines k-fachen Wurfs (k = 3..6), 1er = zehnfaches Schema
function comboPoints(face, count) {
  const base = face === 1 ? 1000 : face * 100;
  return base * Math.pow(10, count - 3);
}

// Analysiert eine Auswahl: Alle gewählten Würfel müssen in der Wertung aufgehen.
// Liefert { valid, score, parts: [{label, points}] }
function analyzeSelection(values) {
  if (!values || values.length === 0) return { valid: false, score: 0, parts: [] };
  if (values.length === 6 && new Set(values).size === 6) {
    return { valid: true, score: STRAIGHT_POINTS, parts: [{ label: 'Straße 1–6', points: STRAIGHT_POINTS }] };
  }
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const v of values) counts[v]++;
  let score = 0;
  const parts = [];
  for (let face = 1; face <= 6; face++) {
    const c = counts[face];
    if (!c) continue;
    const single = SINGLE_POINTS[face] || 0;
    let best = null; // { k, score }
    if (single > 0) best = { k: 0, score: c * single };
    for (let k = 3; k <= c; k++) {
      const rest = c - k;
      if (rest > 0 && single === 0) continue;
      const s = comboPoints(face, k) + rest * single;
      if (!best || s > best.score) best = { k, score: s };
    }
    if (!best) return { valid: false, score: 0, parts: [] };
    score += best.score;
    if (best.k >= 3) {
      parts.push({ label: best.k + '× ' + face + (face === 1 ? 'er' : 'er'), points: comboPoints(face, best.k) });
    }
    const rest = c - best.k;
    if (rest > 0) {
      parts.push({ label: rest + '× ' + face + 'er einzeln', points: rest * single });
    }
  }
  return { valid: true, score, parts };
}

// Bringt der Wurf überhaupt Punkte? (sonst Blitz)
function rollHasScoring(values) {
  if (values.length === 6 && new Set(values).size === 6) return true;
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const v of values) counts[v]++;
  return values.some(v => v === 1 || v === 5) || counts.some(c => c >= 3);
}

// Automatisch beste Auswahl (Indizes) eines Wurfs
function bestTakeIndices(dice) {
  if (dice.length === 6 && new Set(dice).size === 6) return dice.map((_, i) => i);
  const byFace = {};
  dice.forEach((v, i) => { (byFace[v] = byFace[v] || []).push(i); });
  const picked = [];
  for (const face in byFace) {
    const list = byFace[face];
    if (list.length >= 3 || SINGLE_POINTS[face]) picked.push(...list);
  }
  return picked.sort((a, b) => a - b);
}

/* ---------- Zustand ---------- */
const state = {
  screen: 'setup',
  players: [],        // [{ name, total }]
  target: 5000,
  round: 1,
  current: 0,
  playing: [],        // Indizes der noch mitspielenden Spieler
  endgame: false,     // Ziel erreicht, Runde läuft aus
  turn: null,
  logs: [],
  setupPlayers: ['Spieler 1', 'Spieler 2'],
  timers: [],
};

const PLAYER_COLORS = ['#e6b34d', '#5bc0eb', '#c762a8', '#7ec26a', '#e2834f', '#9d8cff', '#54c8b0', '#e2604f'];

/* ---------- Kleine Helfer ---------- */
const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString('de-DE');
const playerName = i => state.players[i].name;
const playerColor = i => PLAYER_COLORS[i % PLAYER_COLORS.length];

function later(fn, ms) {
  const t = setTimeout(fn, ms);
  state.timers.push(t);
  return t;
}
function clearTimers() {
  state.timers.forEach(clearTimeout);
  state.timers = [];
  if (state.flicker) { clearInterval(state.flicker); state.flicker = null; }
}

function log(text) {
  state.logs.unshift(text);
  if (state.logs.length > 40) state.logs.pop();
  renderLog();
}

function showScreen(name) {
  state.screen = name;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(name + '-screen').classList.add('active');
}

/* ---------- Setup-Bildschirm ---------- */

function renderSetupPlayers() {
  const list = $('player-list');
  list.innerHTML = '';
  state.setupPlayers.forEach((name, i) => {
    const li = document.createElement('li');
    li.className = 'player-row';

    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = PLAYER_COLORS[i % PLAYER_COLORS.length];

    const input = document.createElement('input');
    input.type = 'text';
    input.value = name;
    input.maxLength = 18;
    input.setAttribute('aria-label', 'Name von Spieler ' + (i + 1));
    input.addEventListener('input', () => { state.setupPlayers[i] = input.value; });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove-btn';
    remove.textContent = '✕';
    remove.title = 'Spieler entfernen';
    remove.disabled = state.setupPlayers.length <= 1;
    remove.addEventListener('click', () => {
      state.setupPlayers.splice(i, 1);
      renderSetupPlayers();
    });

    li.append(dot, input, remove);
    list.appendChild(li);
  });
  $('add-player').disabled = state.setupPlayers.length >= 8;
}

function readTarget() {
  let v = parseInt($('target-input').value, 10);
  if (!Number.isFinite(v) || v < MIN_BANK) v = MIN_BANK;
  return Math.round(v);
}

function startGame(playerNames, target) {
  clearTimers();
  state.players = playerNames.map(name => ({ name, total: 0 }));
  state.target = target;
  state.round = 1;
  state.current = 0;
  state.playing = state.players.map((_, i) => i);
  state.endgame = false;
  state.logs = [];
  state.turn = null;
  showScreen('game');
  log('Spielstart · Ziel: ' + fmt(target) + ' Punkte');
  startTurn();
}

/* ---------- Modal ---------- */
function openRules() { $('rules-modal').hidden = false; }
function closeRules() { $('rules-modal').hidden = true; }

/* ---------- Zug-Engine ---------- */

function startTurn() {
  state.turn = {
    player: state.current,
    score: 0,        // Punkte im aktuellen Zug
    tray: [],        // [{ dice:[], points, parts }] – aktueller 6er-Zyklus
    cycleTaken: 0,   // genommene Würfel seit letztem Vollwurf
    fullRolls: 0,    // wie oft wurden die 6 Würfel in diesem Zug geworfen
    dice: [],        // aktuelle Würfel (noch nicht behalten)
    selected: new Set(),
    phase: 'idle',
  };
  log('▸ ' + playerName(state.current) + ' ist am Zug.');
  setMessage('');
  rollAll();
}

function rollAll() {
  const t = state.turn;
  t.fullRolls++;
  t.cycleTaken = 0;
  t.tray = [];
  if (t.fullRolls > 1) {
    setMessage('Alle 6 Würfel genommen! Es geht zwingend weiter – neuer Wurf mit allen 6 Würfeln.', 'info');
  }
  doRoll(6);
}

// Eigener Zufall für die Würfel-Animation (Math.random bleibt für echte Würfe)
function flickerFace() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return 1 + (a[0] % 6);
}

function doRoll(n) {
  const t = state.turn;
  t.phase = 'rolling';
  t.selected = new Set();
  t.dice = Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6));
  render();
  // Würfel-Flackern während der Animation
  const diceEls = Array.from(document.querySelectorAll('#dice-area .die'));
  const flicker = setInterval(() => {
    diceEls.forEach(d => setDieFace(d, flickerFace()));
  }, 80);
  state.flicker = flicker;
  later(() => {
    clearInterval(flicker);
    state.flicker = null;
    if (rollHasScoring(t.dice)) {
      t.phase = 'select';
      if (t.fullRolls > 1) {
        // Nachricht vom Vollbild bleibt kurz stehen
      }
      setMessage(t.fullRolls > 1 ? 'Neuer 6er-Wurf – Festschreiben nun erst mit mindestens 3 genommenen Würfeln.' : 'Wähle Würfel zum Behalten aus.', 'info');
      render();
    } else {
      t.phase = 'blitz';
      log('⚡ Blitz! ' + playerName(t.player) + ' verliert ' + fmt(t.score) + ' Punkte.');
      setMessage('⚡ Blitz! Kein Wurf bringt Punkte – der Zug endet ohne Punkte.', 'bad');
      render();
    }
  }, ROLL_ANIMATION_MS);
}

function toggleDie(index) {
  const t = state.turn;
  if (!t || t.phase !== 'select') return;
  if (t.selected.has(index)) t.selected.delete(index);
  else t.selected.add(index);
  render();
}

function autoSelect() {
  const t = state.turn;
  if (!t || t.phase !== 'select') return;
  t.selected = new Set(bestTakeIndices(t.dice));
  render();
}

function confirmSelection() {
  const t = state.turn;
  if (!t || t.phase !== 'select' || t.selected.size === 0) return;
  const values = t.dice.filter((_, i) => t.selected.has(i));
  const res = analyzeSelection(values);
  if (!res.valid || res.score <= 0) {
    setMessage('Ungültige Auswahl – alle gewählten Würfel müssen Punkte geben.', 'bad');
    render();
    return;
  }
  t.score += res.score;
  t.cycleTaken += values.length;
  t.tray.push({ dice: values.slice().sort((a, b) => a - b), points: res.score, parts: res.parts });
  t.dice = t.dice.filter((_, i) => !t.selected.has(i));
  t.selected = new Set();

  if (t.dice.length === 0) {
    // Vollbild: alle 6 genommen -> zwingend weiter mit allen Würfeln
    t.phase = 'hotdice';
    log('🔥 ' + playerName(t.player) + ' hat alle 6 Würfel genommen (+' + fmt(res.score) + ').');
    render();
    later(rollAll, 1100);
  } else {
    t.phase = 'decide';
    setMessage('');
    render();
  }
}

function bankEligible() {
  const t = state.turn;
  if (!t) return { ok: false, reason: '' };
  if (t.score < MIN_BANK) {
    return { ok: false, reason: 'Zum Festschreiben sind mindestens ' + MIN_BANK + ' Punkte im Zug nötig.' };
  }
  if (t.fullRolls >= 2 && t.cycleTaken < MIN_TAKE_AFTER_FULL_REROLL) {
    return { ok: false, reason: 'Nach dem 2. Wurf mit 6 Würfeln musst du mindestens ' + MIN_TAKE_AFTER_FULL_REROLL + ' Würfel genommen haben (bisher: ' + t.cycleTaken + ').' };
  }
  return { ok: true, reason: '' };
}

function bank() {
  const t = state.turn;
  const el = bankEligible();
  if (!el.ok) return;
  const p = state.players[t.player];
  p.total += t.score;
  log('🏦 ' + p.name + ' schreibt ' + fmt(t.score) + ' Punkte fest · Gesamt: ' + fmt(p.total));
  if (!state.endgame && p.total >= state.target) {
    state.endgame = true;
    log('🎯 ' + p.name + ' hat das Ziel (' + fmt(state.target) + ') erreicht! Die Runde wird zu Ende gespielt.');
  }
  t.phase = 'done';
  setMessage('Festgeschrieben: +' + fmt(t.score) + ' Punkte', 'good');
  render();
}

function rollAgain() {
  const t = state.turn;
  if (!t || t.phase !== 'decide' || t.dice.length === 0) return;
  setMessage('');
  doRoll(t.dice.length);
}

/* ---------- Spielerwechsel & Runden ---------- */

function nextPlayer() {
  const playing = state.playing;
  const pos = playing.indexOf(state.current);
  if (pos + 1 < playing.length) {
    state.current = playing[pos + 1];
    startTurn();
  } else {
    finishRound();
  }
}

function finishRound() {
  if (state.endgame) {
    const top = Math.max(...state.playing.map(i => state.players[i].total));
    const leaders = state.playing.filter(i => state.players[i].total === top);
    if (leaders.length === 1) {
      gameOver(leaders[0]);
      return;
    }
    state.playing = leaders;
    log('⚔️ Gleichstand! Stechen zwischen ' + leaders.map(i => playerName(i)).join(' & ') + '.');
    state.round++;
    state.current = leaders[0];
    startTurn();
  } else {
    state.round++;
    state.current = state.playing[0];
    log('— Runde ' + state.round + ' —');
    startTurn();
  }
}

function gameOver(winnerIdx) {
  clearTimers();
  state.turn = null;
  const w = state.players[winnerIdx];
  $('winner-title').textContent = w.name + ' gewinnt! 🎉';
  $('winner-sub').textContent = 'Ziel: ' + fmt(state.target) + ' Punkte · ' + state.round + (state.round === 1 ? ' Runde' : ' Runden');
  const scores = state.players
    .map((p, i) => ({ ...p, i }))
    .sort((a, b) => b.total - a.total);
  const list = $('final-scores');
  list.innerHTML = '';
  scores.forEach((p, rank) => {
    const li = document.createElement('li');
    if (p.i === winnerIdx) li.classList.add('winner');
    li.innerHTML = '<span class="rank">' + (rank + 1) + '.</span>' +
      '<span class="fname">' + escapeHtml(p.name) + '</span>' +
      '<span class="fscore">' + fmt(p.total) + '</span>';
    list.appendChild(li);
  });
  log('🏆 ' + w.name + ' gewinnt das Spiel mit ' + fmt(w.total) + ' Punkten!');
  showScreen('end');
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

/* ---------- Rendering ---------- */

const PIP_LAYOUT = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [1, 3], [3, 1], [3, 3]],
  5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
  6: [[1, 1], [2, 1], [3, 1], [1, 3], [2, 3], [3, 3]],
};

function setDieFace(el, face) {
  el.innerHTML = '';
  for (const [r, c] of PIP_LAYOUT[face]) {
    const pip = document.createElement('span');
    pip.className = 'pip';
    pip.style.gridArea = r + ' / ' + c;
    el.appendChild(pip);
  }
}

function makeDie(face, opts = {}) {
  const el = document.createElement(opts.mini ? 'span' : 'button');
  el.className = opts.mini ? 'mini-die' : 'die';
  if (opts.mini) { setDieFace(el, face); return el; }
  el.type = 'button';
  el.setAttribute('aria-label', 'Würfel ' + face);
  if (opts.index !== undefined) {
    el.dataset.index = opts.index;
    el.style.setProperty('--i', opts.index);
  }
  if (opts.cls) el.className += ' ' + opts.cls;
  setDieFace(el, face);
  return el;
}

function render() {
  if (state.screen !== 'game') return;
  renderMeta();
  renderScoreboard();
  renderTurn();
}

function renderMeta() {
  $('round-num').textContent = state.round;
  $('target-num').textContent = fmt(state.target);
}

function renderScoreboard() {
  const board = $('scoreboard');
  board.innerHTML = '';
  state.players.forEach((p, i) => {
    const li = document.createElement('li');
    li.className = 'score-row' + (i === state.current && state.turn ? ' current' : '');
    if (state.endgame && !state.playing.includes(i)) li.classList.add('score-out');
    const isTurn = i === state.turn?.player;
    const turnPts = isTurn ? state.turn.score : 0;
    const pct = Math.min(100, Math.round(p.total / state.target * 100));
    li.innerHTML =
      '<div class="score-row-top">' +
        '<span class="dot" style="background:' + playerColor(i) + '"></span>' +
        '<span class="score-name">' + escapeHtml(p.name) + '</span>' +
        '<span class="score-total">' + fmt(p.total) + '</span>' +
      '</div>' +
      (isTurn && turnPts > 0 ? '<span class="score-turn">+' + fmt(turnPts) + ' im Zug</span>' : '') +
      '<div class="score-bar"><i style="width:' + pct + '%"></i></div>';
    board.appendChild(li);
  });
}

function setMessage(text, type) {
  state.message = { text, type: type || 'info' };
}

function renderTurn() {
  const t = state.turn;
  const banner = $('turn-banner');
  const scoreEl = $('turn-score');
  const trayWrap = $('tray-wrap');
  const tray = $('kept-tray');
  const diceArea = $('dice-area');
  const diceLabel = $('dice-label');
  const selInfo = $('selection-info');
  const actionBar = $('action-bar');
  const msg = $('message');

  if (!t) { banner.textContent = ''; scoreEl.textContent = ''; diceArea.innerHTML = ''; return; }

  // Banner & Zugpunkte
  banner.innerHTML = '<span class="dot" style="background:' + playerColor(t.player) + '"></span>' +
    escapeHtml(playerName(t.player)) + ' ist am Zug';
  scoreEl.innerHTML = t.score > 0
    ? '<small>Zug-Punkte</small>' + fmt(t.score)
    : '<small>Zug-Punkte</small>0';

  // Behalten-Schale (aktueller Zyklus)
  tray.innerHTML = '';
  t.tray.forEach(group => {
    const g = document.createElement('span');
    g.className = 'tray-group';
    group.dice.forEach(d => g.appendChild(makeDie(d, { mini: true })));
    const pts = document.createElement('span');
    pts.className = 'tray-pts';
    pts.textContent = '+' + fmt(group.points);
    g.appendChild(pts);
    tray.appendChild(g);
  });
  trayWrap.classList.toggle('empty', t.tray.length === 0);

  // Würfel
  diceArea.innerHTML = '';
  const interactive = t.phase === 'select';
  t.dice.forEach((d, i) => {
    const cls = [];
    if (t.phase === 'rolling') cls.push('rolling');
    if (interactive && t.selected.has(i)) cls.push('selected');
    if (t.phase === 'decide' || t.phase === 'blitz' || t.phase === 'done') cls.push(t.phase === 'blitz' ? 'blitzdie' : 'dim');
    const die = makeDie(d, { index: i, cls: cls.join(' ') });
    die.disabled = !interactive;
    diceArea.appendChild(die);
  });

  diceLabel.textContent = {
    rolling: 'Die Würfel fallen …',
    select: 'Tippe Würfel an, um sie zu behalten',
    hotdice: 'Vollbild! Alle 6 Würfel sind weg …',
    decide: 'Noch im Spiel: ' + t.dice.length + ' Würfel',
    blitz: 'Kein Wurf bringt Punkte',
    done: '',
    idle: '',
  }[t.phase] || '';

  // Auswahl-Info
  selInfo.innerHTML = '';
  if (t.phase === 'select' && t.selected.size > 0) {
    const values = t.dice.filter((_, i) => t.selected.has(i));
    const res = analyzeSelection(values);
    if (res.valid && res.score > 0) {
      const p = document.createElement('span');
      p.className = 'sel-points';
      p.textContent = 'Auswahl: ' + fmt(res.score) + ' Punkte';
      selInfo.appendChild(p);
      res.parts.forEach(part => {
        const chip = document.createElement('span');
        chip.className = 'chip';
        chip.innerHTML = escapeHtml(part.label) + ' · <b>' + fmt(part.points) + '</b>';
        selInfo.appendChild(chip);
      });
    } else {
      const p = document.createElement('span');
      p.className = 'sel-invalid';
      p.textContent = '✗ Ungültige Auswahl – alle gewählten Würfel müssen in der Wertung aufgehen';
      selInfo.appendChild(p);
    }
  }

  renderActionBar();
  renderMessage();
}

function renderActionBar() {
  const t = state.turn;
  const bar = $('action-bar');
  bar.innerHTML = '';
  if (!t) return;

  const mk = (label, cls, action, disabled, title) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    b.dataset.action = action;
    if (disabled) b.disabled = true;
    if (title) b.title = title;
    bar.appendChild(b);
    return b;
  };

  if (t.phase === 'select') {
    const values = t.dice.filter((_, i) => t.selected.has(i));
    const res = analyzeSelection(values);
    const ok = t.selected.size > 0 && res.valid && res.score > 0;
    mk('✓ Auswahl behalten' + (ok ? ' (+' + fmt(res.score) + ')' : ''), 'primary', 'confirm', !ok);
    mk('✨ Beste Auswahl', 'ghost', 'autoselect', false);
  } else if (t.phase === 'decide') {
    const el = bankEligible();
    mk('🏦 Festschreiben · ' + fmt(t.score) + ' P.', 'primary', 'bank', !el.ok, el.reason);
    mk('🎲 Weiter würfeln · ' + t.dice.length + ' Würfel', 'ghost', 'rollagain');
    if (!el.ok) {
      const hint = document.createElement('span');
      hint.className = 'bank-hint';
      hint.textContent = 'ℹ️ ' + el.reason;
      bar.appendChild(hint);
    }
  } else if (t.phase === 'blitz' || t.phase === 'done') {
    mk('Weiter → ' + nextPlayerLabel(), 'primary', 'next');
  }
}

function nextPlayerLabel() {
  const playing = state.playing;
  const pos = playing.indexOf(state.current);
  if (pos + 1 < playing.length) {
    return playerName(playing[pos + 1]) + ' ist dran';
  }
  // Rundenende: es geht wieder beim ersten Spieler los
  if (state.endgame) {
    const top = Math.max(...playing.map(i => state.players[i].total));
    const leaders = playing.filter(i => state.players[i].total === top);
    if (leaders.length === 1) return 'Siegerehrung 🏆';
    return 'Stechen: ' + playerName(leaders[0]) + ' ist dran';
  }
  return 'Runde ' + (state.round + 1) + ': ' + playerName(playing[0]) + ' ist dran';
}

function renderMessage() {
  const el = $('message');
  const m = state.message;
  if (!m || !m.text) { el.textContent = ''; el.className = 'message'; return; }
  el.textContent = m.text;
  el.className = 'message ' + m.type;
}

function renderLog() {
  const ul = $('log');
  if (!ul) return;
  ul.innerHTML = '';
  state.logs.forEach(text => {
    const li = document.createElement('li');
    li.textContent = text;
    ul.appendChild(li);
  });
}
/* ---------- Events ---------- */

document.addEventListener('click', e => {
  const die = e.target.closest('#dice-area .die');
  if (die && die.dataset.index !== undefined) {
    toggleDie(parseInt(die.dataset.index, 10));
    return;
  }
  const btn = e.target.closest('[data-action]');
  if (!btn || btn.disabled) return;
  switch (btn.dataset.action) {
    case 'confirm': confirmSelection(); break;
    case 'autoselect': autoSelect(); break;
    case 'bank': bank(); break;
    case 'rollagain': rollAgain(); break;
    case 'next': nextPlayer(); break;
  }
});

$('target-minus').addEventListener('click', () => {
  const el = $('target-input');
  el.value = Math.max(MIN_BANK, (parseInt(el.value, 10) || MIN_BANK) - 250);
});
$('target-plus').addEventListener('click', () => {
  const el = $('target-input');
  el.value = (parseInt(el.value, 10) || MIN_BANK) + 250;
});
document.querySelectorAll('.preset').forEach(b => {
  b.addEventListener('click', () => { $('target-input').value = b.dataset.target; });
});
$('add-player').addEventListener('click', () => {
  if (state.setupPlayers.length >= 8) return;
  state.setupPlayers.push('Spieler ' + (state.setupPlayers.length + 1));
  renderSetupPlayers();
});
$('start-game').addEventListener('click', () => {
  const names = state.setupPlayers.map((n, i) => (n.trim() || ('Spieler ' + (i + 1))).slice(0, 18));
  startGame(names, readTarget());
});

$('rules-open-setup').addEventListener('click', openRules);
$('rules-open').addEventListener('click', openRules);
$('rules-close').addEventListener('click', closeRules);
$('rules-modal').addEventListener('click', e => {
  if (e.target === $('rules-modal')) closeRules();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeRules();
});

/* Neustart mit Zwei-Schritt-Bestätigung */
let restartArmed = false;
$('restart').addEventListener('click', () => {
  if (!restartArmed) {
    restartArmed = true;
    $('restart').textContent = 'Sicher? Erneut klicken';
    later(() => {
      restartArmed = false;
      const r = $('restart');
      if (r) r.textContent = '↺ Neues Spiel';
    }, 3000);
    return;
  }
  restartArmed = false;
  $('restart').textContent = '↺ Neues Spiel';
  clearTimers();
  showScreen('setup');
});

$('rematch').addEventListener('click', () => {
  startGame(state.players.map(p => p.name), state.target);
});
$('new-setup').addEventListener('click', () => {
  state.setupPlayers = state.players.map(p => p.name);
  renderSetupPlayers();
  showScreen('setup');
});

/* ---------- Init ---------- */
renderSetupPlayers();
renderLog();





