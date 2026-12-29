import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { makeTurnTracker, ROLL_MS } from '../lib/turnFx.js';

const HOTDICE_DELAY = 1100; // Pause nach Vollbild bis zum Zwangs-Neuwurf

// Lokales Spiel (Hot-Seat): Die gesamte Logik läuft auf dem SERVER – dieser Hook
// zeigt nur an und schickt Eingaben. Würfel-Animation und Hotdice-Timing bleiben
// rein optisch im Client, genau wie im Online-Modus.
export default function useLocalGame() {
  const [game, setGame] = useState(null);
  const [view, setView] = useState(null);   // vorberechnete UI-Sicht vom Server
  const [selected, setSelected] = useState(() => new Set());
  const [message, setMessage] = useState(null);
  const [rolling, setRolling] = useState(false);
  const [pending, setPending] = useState(false); // Aktion unterwegs -> UI sofort sperren
  const [error, setError] = useState(null);

  const socketRef = useRef(null);
  const sessionRef = useRef(null); // { code, token }
  const pendingRef = useRef(null); // Create-Auftrag, falls der Socket noch nicht verbunden ist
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

  useEffect(() => {
    // Subpath-fähig: liegt das Spiel unter z.B. /5erund1er/, muss der Socket
    // dorthin verbinden (der Reverse-Proxy stript den Prefix wieder weg).
    const base = new URL('.', document.baseURI).pathname;
    const socket = io('/game', { path: `${base}api/socket.io`, transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      const s = sessionRef.current;
      if (s) socket.emit('local:resume', { code: s.code, token: s.token });
      else if (pendingRef.current) {
        socket.emit('local:create', pendingRef.current);
        pendingRef.current = null;
      }
    });
    socket.on('error', p => { setPending(false); showError(p.message); });
    socket.on('local:session', p => { sessionRef.current = { code: p.code, token: p.token }; });
    socket.on('state', p => {
      setPending(false);
      setGame(p.state);
      setView(p.view);
      fx.handle(p.state, p.view);
    });

    return () => {
      socket.close();
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
    };
  }, [fx, showError]);

  // E2E-Zugriff auf vorbestimmte Würfel (Server ignoriert sie ohne E2E_RIGGED=1)
  useEffect(() => {
    window.__5er1er = { rigDice: faces => fx.rigDice(faces) };
  }, [fx]);

  // Aktion an den Server (mit E2E-Queue, falls gesetzt).
  // pending sperrt die UI sofort – bis der neue State (oder Fehler) eintrifft.
  const sendAction = useCallback(action => {
    const s = sessionRef.current;
    if (!s || !socketRef.current) return;
    const payload = { code: s.code, token: s.token, action };
    const q = fx.takeRigged();
    if (q) payload.rigged = q;
    socketRef.current.emit('local:action', payload);
    setPending(true);
  }, [fx]);

  // Neues (lokales) Spiel starten – läuft komplett auf dem Server
  const start = useCallback((names, target) => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    const s = sessionRef.current;
    if (s && socketRef.current) {
      socketRef.current.emit('local:dispose', { code: s.code, token: s.token });
    }
    sessionRef.current = null;
    fx.reset();
    setGame(null); setView(null); setMessage(null); setRolling(false); setPending(false);
    setSelected(new Set());
    if (!socketRef.current) return;
    const payload = { players: names, target };
    const q = fx.takeRigged();
    if (q) payload.rigged = q;
    if (socketRef.current.connected) socketRef.current.emit('local:create', payload);
    else pendingRef.current = payload; // sobald der Socket da ist
  }, [fx]);

  // Vollbild: zwingender Neuwurf nach kurzer Pause (rein optische Verzögerung)
  useEffect(() => {
    if (!game || !game.turn || game.turn.phase !== 'hotdice') return undefined;
    const t = game.turn;
    if (!fx.beginHot(t.player + ':' + t.rollId + ':' + t.tray.length)) return undefined;
    const timer = setTimeout(() => sendAction({ type: 'roll' }), HOTDICE_DELAY);
    timersRef.current.push(timer);
    return () => clearTimeout(timer);
  }, [game, fx, sendAction]);

  const inSelect = !!(game && game.turn && game.turn.phase === 'select' && !rolling && !pending);

  const toggle = useCallback(index => {
    if (!inSelect) return;
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index); else next.add(index);
      return next;
    });
  }, [inSelect]);

  const autoSelect = useCallback(() => {
    if (!inSelect || !view) return;
    setSelected(new Set(view.bestTake));
  }, [inSelect, view]);

  const confirm = useCallback(() => {
    if (!inSelect) return;
    sendAction({ type: 'confirm', indices: [...selected] });
    setSelected(new Set());
  }, [inSelect, sendAction, selected]);

  const canAct = !!(game && game.turn && game.status === 'playing');

  const bank = useCallback(() => { if (canAct && !pending) sendAction({ type: 'bank' }); }, [canAct, pending, sendAction]);
  const rollAgain = useCallback(() => { if (canAct && !pending) sendAction({ type: 'roll' }); }, [canAct, pending, sendAction]);
  const next = useCallback(() => { if (canAct && !pending) sendAction({ type: 'next' }); }, [canAct, pending, sendAction]);

  return {
    game, view, selected, rolling, pending, message, error,
    canAct, waitingFor: null,
    start, toggle, autoSelect, confirm, bank, rollAgain, next,
  };
}
