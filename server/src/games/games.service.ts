import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { applyAction, createGame, MIN_BANK, type Game, type GameAction } from '@5er1er/shared';

export interface LobbyPlayer {
  id: string;
  name: string;
  connected: boolean;
  token: string;
}

export interface Lobby {
  code: string;
  hostId: string;
  target: number;
  players: LobbyPlayer[];
  game: Game | null;
  rev: number;
  createdAt: number;
  lastActivity: number;
}

export interface LobbyView {
  code: string;
  hostId: string;
  target: number;
  started: boolean;
  finished: boolean;
  players: { id: string; name: string; connected: boolean }[];
  rev: number;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I/O/0/1
const CODE_LENGTH = 5;
const MAX_PLAYERS = 8;
const EMPTY_LOBBY_TTL = 30 * 60 * 1000;   // leere/ungestartete Lobby: 30 min
const GAME_TTL = 6 * 60 * 60 * 1000;      // Spiel ohne Aktivität: 6 h

const cleanName = (name: unknown): string => {
  const n = String(name ?? '').trim().slice(0, 18);
  return n || 'Spieler';
};

const clampTarget = (target: unknown): number => {
  const t = Math.round(Number(target));
  if (!Number.isFinite(t)) return 5000;
  return Math.min(10_000_000, Math.max(MIN_BANK, t));
};

@Injectable()
export class GamesService implements OnModuleInit, OnModuleDestroy {
  private readonly lobbies = new Map<string, Lobby>();
  private readonly logger = new Logger(GamesService.name);
  private cleaner?: ReturnType<typeof setInterval>;

  onModuleInit() {
    this.cleaner = setInterval(() => this.cleanup(), 60_000);
  }

  onModuleDestroy() {
    if (this.cleaner) clearInterval(this.cleaner);
  }

  private cleanup() {
    const now = Date.now();
    for (const [code, lobby] of this.lobbies) {
      const anyoneConnected = lobby.players.some(p => p.connected);
      const idle = now - lobby.lastActivity;
      if (!lobby.game && !anyoneConnected && idle > EMPTY_LOBBY_TTL) {
        this.lobbies.delete(code);
        this.logger.log(`Lobby ${code} aufgeräumt (inaktiv)`);
      } else if (lobby.game && idle > GAME_TTL) {
        this.lobbies.delete(code);
        this.logger.log(`Spiel ${code} aufgeräumt (inaktiv)`);
      }
    }
  }

  private newCode(): string {
    for (;;) {
      const bytes = randomBytes(CODE_LENGTH);
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i++) {
        code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
      }
      if (!this.lobbies.has(code)) return code;
    }
  }

  view(lobby: Lobby): LobbyView {
    return {
      code: lobby.code,
      hostId: lobby.hostId,
      target: lobby.target,
      started: !!lobby.game,
      finished: !!lobby.game && lobby.game.status === 'finished',
      players: lobby.players.map(p => ({ id: p.id, name: p.name, connected: p.connected })),
      rev: lobby.rev,
    };
  }

  private touch(lobby: Lobby) {
    lobby.lastActivity = Date.now();
    lobby.rev++;
  }

  getLobby(code: string): Lobby | null {
    return this.lobbies.get(String(code ?? '').toUpperCase().trim()) ?? null;
  }

  findPlayerByToken(lobby: Lobby, token: unknown): LobbyPlayer | null {
    const t = String(token ?? '');
    return lobby.players.find(p => p.token === t) ?? null;
  }

  createLobby(name: unknown, target: unknown): { lobby: Lobby; player: LobbyPlayer } {
    const player: LobbyPlayer = {
      id: randomUUID(),
      name: cleanName(name),
      connected: true,
      token: randomBytes(24).toString('base64url'),
    };
    const lobby: Lobby = {
      code: this.newCode(),
      hostId: player.id,
      target: clampTarget(target),
      players: [player],
      game: null,
      rev: 1,
      createdAt: Date.now(),
      lastActivity: Date.now(),
    };
    this.lobbies.set(lobby.code, lobby);
    this.logger.log(`Lobby ${lobby.code} von ${player.name} erstellt (Ziel ${lobby.target})`);
    return { lobby, player };
  }

  joinLobby(code: unknown, name: unknown): { lobby: Lobby; player: LobbyPlayer } | { error: string } {
    const lobby = this.getLobby(String(code));
    if (!lobby) return { error: 'Kein Spiel mit diesem Code gefunden.' };
    if (lobby.game) return { error: 'Das Spiel läuft bereits – Beitreten nicht mehr möglich.' };
    if (lobby.players.length >= MAX_PLAYERS) return { error: 'Die Lobby ist voll (max. 8 Spieler).' };
    const player: LobbyPlayer = {
      id: randomUUID(),
      name: this.uniqueName(lobby, cleanName(name)),
      connected: true,
      token: randomBytes(24).toString('base64url'),
    };
    lobby.players.push(player);
    this.touch(lobby);
    this.logger.log(`${player.name} ist Lobby ${lobby.code} beigetreten`);
    return { lobby, player };
  }

  private uniqueName(lobby: Lobby, name: string): string {
    const taken = new Set(lobby.players.map(p => p.name));
    if (!taken.has(name)) return name;
    for (let i = 2; i < 100; i++) {
      const candidate = `${name} (${i})`;
      if (!taken.has(candidate)) return candidate;
    }
    return name + ' ' + randomBytes(2).toString('hex');
  }

  resume(lobby: Lobby, player: LobbyPlayer): Lobby {
    player.connected = true;
    this.touch(lobby);
    return lobby;
  }

  leave(lobby: Lobby, player: LobbyPlayer): Lobby {
    if (!lobby.game) {
      lobby.players = lobby.players.filter(p => p.id !== player.id);
      if (lobby.hostId === player.id) {
        lobby.hostId = lobby.players[0]?.id ?? '';
      }
      if (lobby.players.length === 0) {
        this.lobbies.delete(lobby.code);
        this.logger.log(`Lobby ${lobby.code} geleert und entfernt`);
        return lobby;
      }
    } else {
      player.connected = false;
    }
    this.touch(lobby);
    return lobby;
  }

  setConnected(lobby: Lobby, playerId: string, connected: boolean): Lobby | null {
    const player = lobby.players.find(p => p.id === playerId);
    if (!player) return null;
    player.connected = connected;
    lobby.lastActivity = Date.now();
    return lobby;
  }

  setTarget(lobby: Lobby, player: LobbyPlayer, target: unknown): Lobby | { error: string } {
    if (player.id !== lobby.hostId) return { error: 'Nur der Host darf das Ziel ändern.' };
    if (lobby.game) return { error: 'Das Spiel läuft bereits.' };
    lobby.target = clampTarget(target);
    this.touch(lobby);
    return lobby;
  }

  startGame(lobby: Lobby, player: LobbyPlayer): Lobby | { error: string } {
    if (player.id !== lobby.hostId) return { error: 'Nur der Host darf das Spiel starten.' };
    if (lobby.game) return { error: 'Das Spiel läuft bereits.' };
    if (lobby.players.length < 2) return { error: 'Es sind mindestens 2 Spieler nötig.' };
    lobby.game = createGame({
      players: lobby.players.map(p => ({ id: p.id, name: p.name })),
      target: lobby.target,
    });
    this.touch(lobby);
    this.logger.log(`Spiel ${lobby.code} gestartet (${lobby.players.length} Spieler, Ziel ${lobby.target})`);
    return lobby;
  }

  rematch(lobby: Lobby, player: LobbyPlayer): Lobby | { error: string } {
    if (player.id !== lobby.hostId) return { error: 'Nur der Host darf ein neues Spiel starten.' };
    if (!lobby.game || lobby.game.status !== 'finished') {
      return { error: 'Ein neues Spiel ist erst nach Spielende möglich.' };
    }
    lobby.game = createGame({
      players: lobby.players.map(p => ({ id: p.id, name: p.name })),
      target: lobby.target,
    });
    this.touch(lobby);
    this.logger.log(`Revanche in ${lobby.code} gestartet`);
    return lobby;
  }

  applyPlayerAction(lobby: Lobby, player: LobbyPlayer, action: GameAction): Lobby | { error: string } {
    const game = lobby.game;
    if (!game) return { error: 'Das Spiel hat noch nicht begonnen.' };
    if (game.status === 'finished') return { error: 'Das Spiel ist bereits beendet.' };
    const currentPlayer = game.players[game.current];
    if (currentPlayer.id !== player.id) {
      return { error: `Du bist gerade nicht am Zug – ${currentPlayer.name} ist dran.` };
    }
    const res = applyAction(game, action);
    if (!res.ok) return { error: res.error ?? 'Aktion nicht möglich.' };
    this.touch(lobby);
    return lobby;
  }
}
