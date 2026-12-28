import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import type { GameAction } from '@5er1er/shared';
import { GamesService, Lobby, LobbyPlayer, LobbyView } from './games.service';

interface SocketCtx { code: string; playerId: string }

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

@WebSocketGateway({ namespace: 'game', path: '/api/socket.io', cors: { origin: '*' } })
export class GamesGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server!: Server;
  private readonly logger = new Logger(GamesGateway.name);
  private readonly sockets = new Map<string, SocketCtx>();

  constructor(private readonly games: GamesService) {}

  handleConnection(client: Socket) {
    this.logger.debug(`Client verbunden: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    const ctx = this.sockets.get(client.id);
    this.sockets.delete(client.id);
    if (!ctx) return;
    const lobby = this.games.getLobby(ctx.code);
    if (!lobby) return;
    const updated = this.games.setConnected(lobby, ctx.playerId, false);
    if (updated) this.emitPresence(updated);
  }

  /* ---------- Helfer ---------- */

  private attach(client: Socket, lobby: Lobby, playerId: string) {
    this.sockets.set(client.id, { code: lobby.code, playerId });
    void client.join(lobby.code);
  }

  private playersOf(lobby: Lobby) {
    return lobby.players.map(p => ({ id: p.id, name: p.name, connected: p.connected }));
  }

  private emitLobby(lobby: Lobby) {
    const view: LobbyView = this.games.view(lobby);
    this.server.to(lobby.code).emit('lobby', view);
  }

  private emitState(lobby: Lobby) {
    if (!lobby.game) return;
    this.server.to(lobby.code).emit('state', {
      code: lobby.code,
      rev: lobby.rev,
      hostId: lobby.hostId,
      players: this.playersOf(lobby),
      state: lobby.game,
      view: this.games.viewOf(lobby), // vorberechnete UI-Sicht (kein Regelwissen im Client)
    });
  }

  private emitPresence(lobby: Lobby) {
    this.emitLobby(lobby);
    if (lobby.game) this.emitState(lobby);
  }

  private joinedPayload(lobby: Lobby, player: LobbyPlayer) {
    return {
      code: lobby.code,
      token: player.token,
      playerId: player.id,
      hostId: lobby.hostId,
      lobby: this.games.view(lobby),
    };
  }

  /* ---------- Nachrichten ---------- */

  @SubscribeMessage('create')
  onCreate(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const { lobby, player } = this.games.createLobby(
      (body as { name?: unknown })?.name,
      (body as { target?: unknown })?.target,
    );
    this.attach(client, lobby, player.id);
    client.emit('joined', this.joinedPayload(lobby, player));
    this.emitLobby(lobby);
  }

  @SubscribeMessage('join')
  onJoin(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const res = this.games.joinLobby(
      (body as { code?: unknown })?.code,
      (body as { name?: unknown })?.name,
    );
    if ('error' in res) {
      client.emit('error', { message: res.error });
      return;
    }
    this.attach(client, res.lobby, res.player.id);
    client.emit('joined', this.joinedPayload(res.lobby, res.player));
    this.emitLobby(res.lobby);
  }

  @SubscribeMessage('resume')
  onResume(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const lobby = this.games.getLobby(str((body as { code?: unknown })?.code));
    if (!lobby) {
      client.emit('error', { message: 'Kein Spiel mit diesem Code gefunden.' });
      return;
    }
    const player = this.games.findPlayerByToken(lobby, (body as { token?: unknown })?.token);
    if (!player) {
      client.emit('error', { message: 'Sitzung abgelaufen – bitte erneut beitreten.' });
      return;
    }
    this.games.resume(lobby, player);
    this.attach(client, lobby, player.id);
    client.emit('joined', this.joinedPayload(lobby, player));
    this.emitPresence(lobby);
  }

  @SubscribeMessage('leave')
  onLeave(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const lobby = this.games.getLobby(str((body as { code?: unknown })?.code));
    const ctx = this.sockets.get(client.id);
    if (!lobby || !ctx) return;
    const player = lobby.players.find(p => p.id === ctx.playerId);
    if (!player) return;
    this.sockets.delete(client.id);
    void client.leave(lobby.code);
    const updated = this.games.leave(lobby, player);
    if (this.games.getLobby(lobby.code)) this.emitPresence(updated);
    client.emit('left', { code: lobby.code });
  }

  @SubscribeMessage('set-target')
  onSetTarget(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const lobby = this.games.getLobby(str((body as { code?: unknown })?.code));
    const ctx = this.sockets.get(client.id);
    if (!lobby || !ctx) return;
    const player = lobby.players.find(p => p.id === ctx.playerId);
    if (!player) return;
    const res = this.games.setTarget(lobby, player, (body as { target?: unknown })?.target);
    if ('error' in res) {
      client.emit('error', { message: res.error });
      return;
    }
    this.emitLobby(res);
  }

  @SubscribeMessage('start')
  onStart(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const lobby = this.games.getLobby(str((body as { code?: unknown })?.code));
    const ctx = this.sockets.get(client.id);
    if (!lobby || !ctx) return;
    const player = lobby.players.find(p => p.id === ctx.playerId);
    if (!player) return;
    const res = this.games.startGame(lobby, player);
    if ('error' in res) {
      client.emit('error', { message: res.error });
      return;
    }
    this.emitLobby(res);
    this.emitState(res);
  }

  @SubscribeMessage('rematch')
  onRematch(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const lobby = this.games.getLobby(str((body as { code?: unknown })?.code));
    const ctx = this.sockets.get(client.id);
    if (!lobby || !ctx) return;
    const player = lobby.players.find(p => p.id === ctx.playerId);
    if (!player) return;
    const res = this.games.rematch(lobby, player);
    if ('error' in res) {
      client.emit('error', { message: res.error });
      return;
    }
    this.emitLobby(res);
    this.emitState(res);
  }

  @SubscribeMessage('action')
  onAction(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const lobby = this.games.getLobby(str((body as { code?: unknown })?.code));
    const ctx = this.sockets.get(client.id);
    if (!lobby || !ctx) return;
    const player = lobby.players.find(p => p.id === ctx.playerId);
    if (!player) return;
    const action = (body as { action?: GameAction }).action;
    if (!action || typeof action.type !== 'string') {
      client.emit('error', { message: 'Ungültige Aktion.' });
      return;
    }
    this.logger.debug(`Aktion ${lobby.code} ${player.name}: ${action.type}` +
      (action.type === 'confirm' ? ` [${(action.indices || []).join(',')}]` : ''));
    const res = this.games.applyPlayerAction(lobby, player, action);
    if ('error' in res) {
      client.emit('error', { message: res.error });
      return;
    }
    this.emitState(res);
  }

  /* ---------- Local-Modus (Hot-Seat: ein Gerät, Logik komplett auf dem Server) ---------- */

  @SubscribeMessage('local:create')
  onLocalCreate(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const b = body as { players?: unknown; target?: unknown; rigged?: unknown };
    const res = this.games.createLocalLobby(b.players, b.target, b.rigged);
    if ('error' in res) {
      client.emit('error', { message: res.error });
      return;
    }
    this.attach(client, res.lobby, '');
    client.emit('local:session', { code: res.lobby.code, token: res.token });
    this.emitState(res.lobby);
  }

  @SubscribeMessage('local:resume')
  onLocalResume(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const b = body as { code?: unknown; token?: unknown };
    const lobby = this.games.getLobby(str(b.code));
    if (!lobby || lobby.mode !== 'local') {
      client.emit('error', { message: 'Kein lokales Spiel mit diesem Code gefunden.' });
      return;
    }
    if (!lobby.ownerToken || str(b.token) !== lobby.ownerToken) {
      client.emit('error', { message: 'Sitzung ungültig – bitte neues Spiel starten.' });
      return;
    }
    this.attach(client, lobby, '');
    this.emitState(lobby);
  }

  @SubscribeMessage('local:action')
  onLocalAction(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const b = body as { code?: unknown; token?: unknown; action?: GameAction; rigged?: unknown };
    const lobby = this.games.getLobby(str(b.code));
    if (!lobby || lobby.mode !== 'local') return;
    const action = b.action;
    if (!action || typeof action.type !== 'string') {
      client.emit('error', { message: 'Ungültige Aktion.' });
      return;
    }
    const res = this.games.applyLocalAction(lobby, b.token, action, b.rigged);
    if ('error' in res) {
      client.emit('error', { message: res.error });
      return;
    }
    this.emitState(res);
  }

  @SubscribeMessage('local:dispose')
  onLocalDispose(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const b = body as { code?: unknown; token?: unknown };
    const lobby = this.games.getLobby(str(b.code));
    if (!lobby || lobby.mode !== 'local') return;
    this.games.disposeLocal(lobby, b.token);
  }
}
