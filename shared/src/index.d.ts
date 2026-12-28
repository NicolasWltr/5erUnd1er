// Typdeklarationen (losgelöst) für die Nutzung aus TypeScript (NestJS-Server)
export declare const MIN_BANK: number;
export declare const STRAIGHT_POINTS: number;
export declare const MIN_TAKE_AFTER_FULL_REROLL: number;
export declare const SINGLE_POINTS: Record<number, number>;

export declare function fmt(n: number): string;
export declare function comboPoints(face: number, count: number): number;
export declare function analyzeSelection(values: number[]):
  { valid: boolean; score: number; parts: { label: string; points: number }[] };
export declare function rollHasScoring(values: number[]): boolean;
export declare function fullTakeAvailable(dice: number[]): boolean;
export declare function bestTakeIndices(dice: number[]): number[];
export declare function rollDice(count: number, rng?: () => number): number[];
export declare function nextPlayerLabel(game: Game): string;
export declare function messageFor(game: Game): { text: string; type: string } | null;

export interface SelectionPreview {
  valid: boolean;
  score: number;
  parts: { label: string; points: number }[];
}

export interface GameView {
  nextLabel: string;
  bestTake: number[];
  fullTake: boolean;
  bank: { ok: boolean; reason: string };
  message: { text: string; type: string } | null;
  previews: Record<string, SelectionPreview> | null;
}

export declare function computeView(game: Game | null): GameView;

export interface Player {
  id?: string;
  name: string;
  total: number;
}
export interface Turn {
  player: number;
  score: number;
  tray: { dice: number[]; points: number; parts: { label: string; points: number }[] }[];
  cycleTaken: number;
  fullRolls: number;
  rollId: number;
  dice: number[];
  phase: string;
}
export interface Game {
  status: 'playing' | 'finished';
  target: number;
  round: number;
  current: number;
  playing: number[];
  endgame: boolean;
  players: Player[];
  turn: Turn | null;
  logs: string[];
  winner: number | null;
  rollSeq?: number;
}
export declare type GameAction =
  | { type: 'confirm'; indices: number[] }
  | { type: 'bank' }
  | { type: 'roll' }
  | { type: 'next' };

export declare function createGame(opts: { players: { id?: string; name: string }[]; target: number; rng?: () => number }): Game;
export declare function bankEligible(turn: Turn | null): { ok: boolean; reason: string };
export declare function applyAction(game: Game, action: GameAction, rng?: () => number): { ok: boolean; error?: string };
