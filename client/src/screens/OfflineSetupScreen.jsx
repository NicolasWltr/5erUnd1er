import { useState } from 'react';
import { MIN_BANK } from '@5er1er/shared';
import { playerColor } from '../lib/dice.js';

// Setup für das Offline-Hot-Seat-Spiel (Ziel + Spieler)
export default function OfflineSetupScreen({ players, target, onPlayersChange, onTargetChange, onStart, onOpenRules, onBack }) {
  const [targetInput, setTargetInput] = useState(String(target));

  const readTarget = () => {
    let v = parseInt(targetInput, 10);
    if (!Number.isFinite(v) || v < MIN_BANK) v = MIN_BANK;
    return Math.round(v);
  };

  const step = d => {
    let v = (parseInt(targetInput, 10) || MIN_BANK) + d;
    if (v < MIN_BANK) v = MIN_BANK;
    setTargetInput(String(v));
    onTargetChange(v);
  };

  const setPreset = v => { setTargetInput(String(v)); onTargetChange(v); };

  const start = () => {
    const names = players.map((n, i) => (n.trim() || ('Spieler ' + (i + 1))).slice(0, 18));
    onTargetChange(readTarget());
    onStart(names, readTarget());
  };

  return (
    <section className="screen active" id="setup-screen">
      <div className="setup-wrap">
        <header className="setup-header">
          <div className="logo">🎲</div>
          <h1>5er &amp; 1er</h1>
          <p className="subtitle">
            Das Würfelspiel mit Combos, Blitzen &amp; Nervenkitzel –<br />
            lokal gegen deine Freunde.
          </p>
        </header>

        <div className="card setup-card">
          <div className="field">
            <label htmlFor="target-input">Ziel-Punktzahl</label>
            <div className="target-row">
              <button type="button" className="step-btn" aria-label="Ziel senken" onClick={() => step(-250)}>−</button>
              <input
                id="target-input" type="number" min={MIN_BANK} step="250"
                value={targetInput}
                onChange={e => { setTargetInput(e.target.value); const v = parseInt(e.target.value, 10); if (Number.isFinite(v)) onTargetChange(Math.max(MIN_BANK, v)); }}
              />
              <button type="button" className="step-btn" aria-label="Ziel erhöhen" onClick={() => step(250)}>+</button>
            </div>
            <div className="preset-row">
              <button type="button" className="preset" onClick={() => setPreset(2000)}>2.000 · Schnell</button>
              <button type="button" className="preset" onClick={() => setPreset(5000)}>5.000 · Klassisch</button>
              <button type="button" className="preset" onClick={() => setPreset(10000)}>10.000 · Marathon</button>
            </div>
          </div>

          <div className="field">
            <label>Spieler <span className="hint">(1–8 · Namen anklickbar)</span></label>
            <ul className="player-list">
              {players.map((name, i) => (
                <li className="player-row" key={i}>
                  <span className="dot" style={{ background: playerColor(i) }} />
                  <input
                    type="text" value={name} maxLength={18}
                    aria-label={'Name von Spieler ' + (i + 1)}
                    onChange={e => {
                      const next = players.slice();
                      next[i] = e.target.value;
                      onPlayersChange(next);
                    }}
                  />
                  <button
                    type="button" className="remove-btn" title="Spieler entfernen"
                    disabled={players.length <= 1}
                    onClick={() => onPlayersChange(players.filter((_, j) => j !== i))}
                  >✕</button>
                </li>
              ))}
            </ul>
            <button
              type="button" className="ghost" disabled={players.length >= 8}
              onClick={() => onPlayersChange([...players, 'Spieler ' + (players.length + 1)])}
            >+ Spieler hinzufügen</button>
          </div>

          <button type="button" className="primary big" onClick={start}>Spiel starten 🎲</button>
          <button type="button" className="ghost" onClick={onBack}>← Zurück zum Menü</button>
        </div>

        <button type="button" className="link-btn" onClick={onOpenRules}>📜 Spielregeln ansehen</button>
      </div>
    </section>
  );
}
