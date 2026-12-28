import { useCallback, useEffect, useRef, useState } from 'react';
import { createGame, applyAction, bestTakeIndices, fmt } from '@5er1er/shared';

const ROLL_MS = 750;        // Dauer der Würfel-Animation
const HOTDICE_DELAY = 1100; // Pause nach Vollbild bis zum Zwangs-Neuwurf

// Offline-Spiel (Hot-Seat): Engine aus @5er1er/shared + Roll-Animation
export default function useOfflineGame() {
  const [game, setGame] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [message, setMessage] = useState(null);
  const [rolling, setRolling] = useState(false);
  const gameRef = useRef(null);
  const timersRef = useRef([]);

  const later = useCallback((fn, ms) => {
    timersRef.current.push(setTimeout(fn, ms));
  }, []);

  useEffect(() => () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  }, []);

  const commit = useCallback(g => {
    gameRef.current = g;
    setGame(g);
  }, []);

  // Engine-Aktion anwenden (auf einer Kopie, bei Fehler: Meldung)
  const act = useCallback(action => {
    const prev = gameRef.current;
    if (!prev || prev.status === 'finished') return null;
    const g = structuredClone(prev);
    const res = applyAction(g, action);
    if (!res.ok) {
      setMessage({ text: res.error, type: 'bad' });
      return null;
    }
    commit(g);
    return g;
  }, [commit]);

  // Roll-Animation: 750 ms flackern, danach Phase-spezifische Nachricht
  const animateRoll = useCallback(g => {
    setRolling(true);
    later(() => {
      setRolling(false);
      const t = g.turn;
      if (!t) return;
      if (t.phase === 'blitz') {
        setMessage({ text: '⚡ Blitz! Kein Wurf bringt Punkte – der Zug endet ohne Punkte.', type: 'bad' });
      } else if (t.phase === 'select' && t.dice.length === 6 && t.fullRolls > 1) {
        setMessage({ text: 'Neuer 6er-Wurf – Festschreiben nun erst mit mindestens 3 genommenen Würfeln.', type: 'info' });
      } else if (t.phase === 'select') {
        setMessage({ text: 'Wähle Würfel zum Behalten aus.', type: 'info' });
      }
    }, ROLL_MS);
  }, [later]);

  const start = useCallback((names, target) => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    const g = createGame({ players: names.map(name => ({ name })), target });
    setSelected(new Set());
    setMessage(null);
    commit(g);
    animateRoll(g);
  }, [commit, animateRoll]);

  const toggle = useCallback(index => {
    const t = gameRef.current && gameRef.current.turn;
    if (!t || t.phase !== 'select' || rolling) return;
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index); else next.add(index);
      return next;
    });
  }, [rolling]);

  const autoSelect = useCallback(() => {
    const t = gameRef.current && gameRef.current.turn;
    if (!t || t.phase !== 'select' || rolling) return;
    setSelected(new Set(bestTakeIndices(t.dice)));
  }, [rolling]);

  const confirm = useCallback(() => {
    const g = act({ type: 'confirm', indices: [...selected] });
    if (!g) return;
    setSelected(new Set());
    if (g.turn.phase === 'hotdice') {
      setMessage({ text: 'Alle 6 Würfel genommen! Es geht zwingend weiter – neuer Wurf mit allen 6 Würfeln.', type: 'info' });
      later(() => {
        if (gameRef.current && gameRef.current.turn && gameRef.current.turn.phase === 'hotdice') {
          const g2 = act({ type: 'roll' });
          if (g2) animateRoll(g2);
        }
      }, HOTDICE_DELAY);
    } else {
      setMessage(null);
    }
  }, [act, selected, later, animateRoll]);

  const bank = useCallback(() => {
    const g = act({ type: 'bank' });
    if (g) setMessage({ text: 'Festgeschrieben: +' + fmt(g.turn.score) + ' Punkte', type: 'good' });
  }, [act]);

  const rollAgain = useCallback(() => {
    const g = act({ type: 'roll' });
    if (g) { setSelected(new Set()); setMessage(null); animateRoll(g); }
  }, [act, animateRoll]);

  const next = useCallback(() => {
    const g = act({ type: 'next' });
    if (g && g.status === 'playing' && g.turn) {
      setSelected(new Set());
      setMessage(null);
      animateRoll(g);
    }
  }, [act, animateRoll]);

  return {
    game, selected, rolling, message,
    start, toggle, autoSelect, confirm, bank, rollAgain, next,
    canAct: true, waitingFor: null,
  };
}
