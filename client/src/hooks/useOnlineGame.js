import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { makeTurnTracker, ROLL_MS } from '../lib/turnFx.js';

const HOTDICE_DELAY = 1100;
const tokenKey = code => `5er1er:token:${code}`;

// Online-Spiel: Socket.io-Verbindung zum NestJS-Backend (Namespace /game).
// Die gesamte Logik läuft auf dem Server – dieser Hook zeigt an und schickt
// Eingaben. Wurf-Animation und Meldungs-Timing sind rein optisch.
export default function useOnlineGame() {
  const [connected, setConnected] = useState(false);
  const [lobby, setLobby] = useState(null);   // { code, hostId, target, started, finished, players, rev }
  const [game, setGame] = useState(null);     // Engine-Zustand vom Server
  const [view, setView] = useState(null);     // vorberechnete UI-Sicht vom Server
  const [presence, setPresence] = useState([]);
  const [me, setMe] = useState(null);         // { code, token, playerId }
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [rolling, setRolling] = useState(false);
  const [pending, setPending] = useState(false); // Aktion unterwegs -> UI sofort sperren
  const [selected, setSelected] = useState(() => new Set());

  const socketRef = useRef(null);
  const meRef = useRef(null);
  const timersRef = useRef([]);
  const errorTimer = useRef(null);

  const showError = useCallback(msg => {
    setError(msg);
    clearTimeout(errorTimer.current);
    errorTimer.current = setTimeout(() => setError(null), 4000);
  }, []);

  const [fx] = useState(() => makeTurnTracker({
    setRolling,
    setMessage,
    later: fn => timersRef.current.push(setTimeout(fn, ROLL_MS)),
    clearSelection: () => setSelected(new Set()),
  }));

  const reset = useCallback(() => {
    if (meRef.current) {
      try { localStorage.removeItem(tokenKey(meRef.current.code)); } catch { /* ignore */ }
    }
    meRef.current = null;
    fx.reset();
    setMe(null); setLobby(null); setGame(null); setView(null); setPresence([]);
    setSelected(new Set()); setMessage(null); setRolling(false); setPending(false);
  }, [fx]);

  useEffect(() => {
    // Subpath-fähig: liegt das Spiel unter z.B. /5erund1er/, muss der Socket
    // dorthin verbinden (der Reverse-Proxy stript den Prefix wieder weg).
    const base = new URL('.', document.baseURI).pathname;
    const socket = io('/game', { path: `${base}api/socket.io`, transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      if (meRef.current) socket.emit('resume', { code: meRef.current.code, token: meRef.current.token });
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('error', p => { setPending(false); showError(p.message); });
    socket.on('left', () => reset());

    socket.on('joined', p => {
      const session = { code: p.code, token: p.token, playerId: p.playerId };
      meRef.current = session;
      setMe(session);
      try { localStorage.setItem(tokenKey(p.code), JSON.stringify(session)); } catch { /* ignore */ }
      setLobby(p.lobby);
      setPresence(p.lobby.players);
    });

    socket.on('lobby', p => {
      setLobby(p);
      setPresence(p.players);
    });

    socket.on('state', p => {
      setPending(false);
      setGame(p.state);
      setView(p.view);
      setPresence(p.players || []);
      fx.handle(p.state, p.view);
    });

    return () => {
      socket.close();
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
    };
  }, [fx, showError, reset]);

  const canAct = !!(game && me && game.status === 'playing' && game.players[game.current].id === me.playerId);

  // Vollbild: zwingender Neuwurf nach kurzer Pause (nur der aktive Spieler sendet)
  useEffect(() => {
    if (!canAct || !game || !game.turn || game.turn.phase !== 'hotdice') return undefined;
    const t = game.turn;
    if (!fx.beginHot(t.player + ':' + t.rollId + ':' + t.tray.length)) return undefined;
    const timer = setTimeout(() => {
      const session = meRef.current;
      if (session && socketRef.current) {
        socketRef.current.emit('action', {
          code: session.code, token: session.token, action: { type: 'roll' },
        });
      }
    }, HOTDICE_DELAY);
    timersRef.current.push(timer);
    return () => clearTimeout(timer);
  }, [canAct, game, fx]);

  const send = useCallback((event, payload) => {
    if (socketRef.current) socketRef.current.emit(event, payload);
  }, []);
  const sendOwn = useCallback((event, extra = {}) => {
    const s = meRef.current;
    if (s && socketRef.current) socketRef.current.emit(event, { code: s.code, token: s.token, ...extra });
  }, []);

  const create = useCallback((name, target) => send('create', { name, target }), [send]);
  const join = useCallback((code, name) =>
    send('join', { code: String(code).toUpperCase().trim(), name }), [send]);

  const tryResume = useCallback(code => {
    let session = null;
    try { session = JSON.parse(localStorage.getItem(tokenKey(code)) || 'null'); } catch { /* ignore */ }
    if (!session) return false;
    send('resume', { code, token: session.token });
    return true;
  }, [send]);

  const leave = useCallback(() => {
    sendOwn('leave');
    reset();
  }, [sendOwn, reset]);

  const start = useCallback(() => sendOwn('start'), [sendOwn]);
  const setTarget = useCallback(target => sendOwn('set-target', { target }), [sendOwn]);
  const rematch = useCallback(() => sendOwn('rematch'), [sendOwn]);
  // Aktion ans Backend – pending sperrt die UI sofort bis zum neuen State.
  const sendAction = useCallback(action => {
    sendOwn('action', { action });
    setPending(true);
  }, [sendOwn]);

  const inSelect = canAct && game && game.turn && game.turn.phase === 'select' && !rolling && !pending;

  const toggle = useCallback(index => {
    if (!inSelect) return;
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index); else next.add(index);
      return next;
    });
  }, [inSelect]);

  // "Beste Auswahl" kommt vorberechnet vom Server (kein Regelwissen im Client)
  const autoSelect = useCallback(() => {
    if (!inSelect || !view) return;
    setSelected(new Set(view.bestTake));
  }, [inSelect, view]);

  const confirm = useCallback(() => {
    if (!inSelect) return;
    sendAction({ type: 'confirm', indices: [...selected] });
    setSelected(new Set());
  }, [inSelect, sendAction, selected]);

  const bank = useCallback(() => { if (canAct && !pending) sendAction({ type: 'bank' }); }, [canAct, pending, sendAction]);
  const rollAgain = useCallback(() => { if (canAct && !pending) sendAction({ type: 'roll' }); }, [canAct, pending, sendAction]);
  const next = useCallback(() => { if (canAct && !pending) sendAction({ type: 'next' }); }, [canAct, pending, sendAction]);

  const waitingFor = !canAct && game && game.turn && game.status === 'playing'
    ? game.players[game.current].name
    : null;

  return {
    connected, lobby, game, view, presence, me, error, message, rolling, pending, selected,
    canAct, waitingFor,
    create, join, tryResume, leave, start, setTarget, rematch,
    toggle, autoSelect, confirm, bank, rollAgain, next,
  };
}
