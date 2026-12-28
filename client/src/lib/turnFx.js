// Geteilter Zustands-Tracker für Spiel-States vom Server (Online & Lokal).
// Er wandelt aufeinanderfolgende Server-States in reine Darstellungs-Effekte:
// Wurf-Animation, Auswahl-Reset, Statusmeldungen (mit dem richtigen Timing).
// Enthält keinerlei Spielregeln – alle Bewertungen kommen vom Server (view).

export const ROLL_MS = 750;

export function makeTurnTracker({ setRolling, setMessage, later, clearSelection }) {
  const rollId = { current: 0 };
  const player = { current: -1 };
  const hot = { current: '' };
  const queue = { current: null }; // E2E: Würfel-Queue (Spiegel des Serverstands)

  return {
    // E2E-Hook: vorbestimmte Würfel für die nächsten Würfe (nur wirksam,
    // wenn der Server mit E2E_RIGGED=1 läuft – sonst ignoriert er sie).
    rigDice(faces) {
      queue.current = Array.isArray(faces) && faces.length ? faces.slice() : null;
    },
    // Verbleibende Queue für die nächste Nachricht an den Server (null = leer).
    takeRigged() {
      return queue.current && queue.current.length ? queue.current : null;
    },

    // Ein neuer State: regelt Animation, Auswahl und Meldungen.
    // state = Engine-Zustand, view = vom Server vorberechnete UI-Sicht.
    handle(state, view) {
      const t = state.turn;
      if (!t) return;
      // Neues Spiel (Revanche)? -> Zähler zurücksetzen (rollId startet wieder bei 1).
      // WICHTIG: nur echter Rücksprung (<), nicht Gleichstand (=) – confirm/bank
      // lassen rollId unverändert und sind KEIN neuer Wurf (keine Animation).
      if (t.rollId < rollId.current) {
        rollId.current = 0;
        hot.current = ''; // Hotdice-Auto-Wurf nicht durch alten Spielstand blockieren
      }
      const newRoll = t.rollId > rollId.current;
      const newPlayer = t.player !== player.current;
      if (newRoll || newPlayer) clearSelection();
      if (newPlayer) setMessage(null); // Spielerwechsel: alte Meldung sofort weg
      if (newRoll) {
        rollId.current = t.rollId;
        setRolling(true);
        later(() => {
          setRolling(false);
          setMessage(view ? view.message : null);
        }, ROLL_MS);
        // E2E-Queue spiegeln: der Server hat so viele Würfel konsumiert, wie
        // jetzt auf dem Tisch liegen.
        if (queue.current) queue.current.splice(0, t.dice.length);
      } else {
        setMessage(view ? view.message : null);
      }
      player.current = t.player;
    },

    // Vollbild-Zwangs-Neuwurf genau einmal pro Wurf auslösen?
    // (true = noch nicht ausgelöst für diesen Schlüssel)
    beginHot(key) {
      if (hot.current === key) return false;
      hot.current = key;
      return true;
    },

    reset() {
      rollId.current = 0;
      player.current = -1;
      hot.current = '';
    },
  };
}
