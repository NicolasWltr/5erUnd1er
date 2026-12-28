// Würfel-Darstellung & Spielerfarben

export const PIP_LAYOUT = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [1, 3], [3, 1], [3, 3]],
  5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
  6: [[1, 1], [2, 1], [3, 1], [1, 3], [2, 3], [3, 3]],
};

export const PLAYER_COLORS = [
  '#e6b34d', '#5bc0eb', '#c762a8', '#7ec26a',
  '#e2834f', '#9d8cff', '#54c8b0', '#e2604f',
];

export const playerColor = i => PLAYER_COLORS[i % PLAYER_COLORS.length];

// Zufallsface nur für die Würfel-Animation (echte Würfe laufen über die Engine)
export function flickerFace() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return 1 + (a[0] % 6);
}
