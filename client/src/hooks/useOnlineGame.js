import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { fmt, bestTakeIndices } from '@5er1er/shared';

const ROLL_MS = 750;
const HOTDICE_DELAY = 1100;
const tokenKey = code => `5er1er:token:${code}`;

// Online-Spiel: Socket.io-Verbindung zum NestJS-Backend (Namespace /game)
export default function useOnlineGame() {
  const [connected, setConnected] = useState(false);
  const [lobby, setLobby] = useState(null);   // { code, hostId, target, started, finished, players, rev }
  const [game, setGame] = useState(null);     // Game aus der Engine
  const [presence, setPresence] = useState([]);
  const [me, setMe] = useState(null);         // { code, token, playerId }
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [rolling, setRolling] = useState(false);
  const [selected, setSelected] = useState(() => new Set());

  const socketRef = useRef(null);
  const meRef = useRef(null);
  const rollIdRef = useRef(0);
  const playerRef = useRef(-1);
  const hotRef = useRef('');
  const timersRef = useRef([]);
  const errorTimer = useRef(null);

  const later = useCallback((fn, ms) => {
    timersRef.current.push(setTimeout(fn, ms));
  }, []);

  const showError = useCallback(msg => {
    setError(msg);
    clearTimeout(errorTimer.current);
    errorTimer.current = setTimeout(() => setError(null), 4000);
  }, []);

  const reset = useCallback(() => {
    if (meRef.current) {
      try { localStorage.removeItem(tokenKey(meRef.current.code)); } catch { /* ignore */ }
    }
    meRef.current = null;
    setMe(null); setLobby(null); setGame(null); setPresence([]);
    setSelected(new Set()); setMessage(null); setRolling(false);
    rollIdRef.current = 0; playerRef.current = -1; hotRef.current = '';
  }, []);

  useEffect(() => {
    const socket = io('/game', { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      if (meRef.current) socket.emit('resume', { code: meRef.current.code, token: meRef.current.token });
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('error', p => showError(p.message));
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
      setGame(p.state);
      setPresence(p.players || []);
      const t = p.state.turn;
      if (!t) return;
      // Neues Spiel (Revanche)? -> Zähler zurücksetzen (rollId startet wieder bei 1).
      // WICHTIG: nur echter Rücksprung (<), nicht Gleichstand (=) – confirm/bank
      // lassen rollId unverändert und sind KEIN neuer Wurf (keine Animation).
      if (t.rollId < rollIdRef.current) {
        rollIdRef.current = 0;
        hotRef.current = ''; // Hotdice-Auto-Wurf nicht durch alten Spielstand blockieren
      }
      const newRoll = t.rollId > rollIdRef.current;
      const newPlayer = t.player !== playerRef.current;
      if (newRoll || newPlayer) setSelected(new Set());
      if (newRoll) {
        rollIdRef.current = t.rollId;
        setRolling(true);
        later(() => {
          setRolling(false);
          if (t.phase === 'blitz') {
            setMessage({ text: '⚡ Blitz! Kein Wurf bringt Punkte – der Zug endet ohne Punkte.', type: 'bad' });
          } else if (t.phase === 'select' && t.dice.length === 6 && t.fullRolls > 1) {
            setMessage({ text: 'Neuer 6er-Wurf – Festschreiben nun erst mit mindestens 3 genommenen Würfeln.', type: 'info' });
          } else if (t.phase === 'select') {
            setMessage({ text: 'Wähle Würfel zum Behalten aus.', type: 'info' });
          }
        }, ROLL_MS);
      } else if (!newPlayer) {
        if (t.phase === 'decide') setMessage(null);
        else if (t.phase === 'done') setMessage({ text: 'Festgeschrieben: +' + fmt(t.score) + ' Punkte', type: 'good' });
      }
      playerRef.current = t.player;
    });

    return () => {
      socket.close();
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
    };
  }, [later, showError, reset]);

  const canAct = !!(game && me && game.status === 'playing' && game.players[game.current].id === me.playerId);

  // Vollbild: zwingender Neuwurf nach kurzer Pause (nur der aktive Spieler sendet)
  useEffect(() => {
    if (!canAct || !game || !game.turn || game.turn.phase !== 'hotdice') return undefined;
    const t = game.turn;
    const key = t.player + ':' + t.rollId + ':' + t.tray.length;
    if (hotRef.current === key) return undefined;
    hotRef.current = key;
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
  }, [canAct, game]);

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
  const sendAction = useCallback(action => sendOwn('action', { action }), [sendOwn]);

  const inSelect = canAct && game && game.turn && game.turn.phase === 'select' && !rolling;

  const toggle = useCallback(index => {
    if (!inSelect) return;
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index); else next.add(index);
      return next;
    });
  }, [inSelect]);

  const autoSelect = useCallback(() => {
    if (!inSelect || !game) return;
    setSelected(new Set(bestTakeIndices(game.turn.dice)));
  }, [inSelect, game]);

  const confirm = useCallback(() => {
    if (!inSelect) return;
    sendAction({ type: 'confirm', indices: [...selected] });
    setSelected(new Set());
  }, [inSelect, sendAction, selected]);

  const bank = useCallback(() => { if (canAct) sendAction({ type: 'bank' }); }, [canAct, sendAction]);
  const rollAgain = useCallback(() => { if (canAct) sendAction({ type: 'roll' }); }, [canAct, sendAction]);
  const next = useCallback(() => { if (canAct) sendAction({ type: 'next' }); }, [canAct, sendAction]);

  const waitingFor = !canAct && game && game.turn && game.status === 'playing'
    ? game.players[game.current].name
    : null;

  return {
    connected, lobby, game, presence, me, error, message, rolling, selected,
    canAct, waitingFor,
    create, join, tryResume, leave, start, setTarget, rematch,
    toggle, autoSelect, confirm, bank, rollAgain, next,
  };
}
