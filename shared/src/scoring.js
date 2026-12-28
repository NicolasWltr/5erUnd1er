// Punkte-Engine für 5er & 1er – wird von Client (React) und Server (NestJS) genutzt

export const MIN_BANK = 350;                  // Mindestpunktzahl zum Festschreiben
export const STRAIGHT_POINTS = 2000;          // Straße 1–6
export const MIN_TAKE_AFTER_FULL_REROLL = 3;  // Nach dem 2. Mal "6 Würfel" mind. 3 Würfel nehmen
export const SINGLE_POINTS = { 1: 100, 5: 50 };

// Deutsche Zahlenformatierung (1.000.000)
export function fmt(n) {
  return n.toLocaleString('de-DE');
}

// Wert eines k-fachen Wurfs (k = 3..6); 1er = zehnfaches Schema
export function comboPoints(face, count) {
  const base = face === 1 ? 1000 : face * 100;
  return base * Math.pow(10, count - 3);
}

// Analysiert eine Auswahl: Alle gewählten Würfel müssen in der Wertung aufgehen.
// Liefert { valid, score, parts: [{label, points}] }
export function analyzeSelection(values) {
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
      parts.push({ label: best.k + '× ' + face + 'er', points: comboPoints(face, best.k) });
    }
    const rest = c - best.k;
    if (rest > 0) {
      parts.push({ label: rest + '× ' + face + 'er einzeln', points: rest * single });
    }
  }
  return { valid: true, score, parts };
}

// Bringt der Wurf überhaupt Punkte? (sonst Blitz)
export function rollHasScoring(values) {
  if (values.length === 6 && new Set(values).size === 6) return true;
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const v of values) counts[v]++;
  return values.some(v => v === 1 || v === 5) || counts.some(c => c >= 3);
}

// Automatisch beste Auswahl (Indizes) eines Wurfs
export function bestTakeIndices(dice) {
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

// Können alle Würfel dieses Wurfs genutzt werden? (Pflicht-Vollnahme:
// dann müssen auch alle genommen werden, Teilwahlen sind verboten)
export function fullTakeAvailable(dice) {
  const res = analyzeSelection(dice);
  return res.valid && res.score > 0;
}

// Wirfelt n Würfel mit injizierbarem Zufall (für Tests deterministisch)
export function rollDice(count, rng = Math.random) {
  return Array.from({ length: count }, () => 1 + Math.floor(rng() * 6));
}
