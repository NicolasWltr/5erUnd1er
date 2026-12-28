import { useState } from 'react';
import { fmt, MIN_BANK } from '@5er1er/shared';
import { playerColor } from '../lib/dice.js';

// Online-Lobby: Code teilen, Spielerliste, Host startet
export default function LobbyScreen({ lobby, me, connected, onStart, onSetTarget, onLeave, onOpenRules }) {
  const [copied, setCopied] = useState(false);
  const isHost = me && lobby && me.playerId === lobby.hostId;
  const shareUrl = lobby ? `${location.origin}${location.pathname}?code=${lobby.code}` : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* Clipboard nicht verfügbar */ }
  };

  if (!lobby) return null;

  return (
    <section className="screen active">
      <div className="setup-wrap">
        <header className="setup-header">
          <div className="logo">⏳</div>
          <h1>Spiel-Lobby</h1>
          <p className="subtitle">Teile den Code – sobald alle da sind,<br />startet der Host das Spiel.</p>
        </header>

        <div className="card setup-card">
          <div className="field">
            <label>Game-Code</label>
            <div className="code-display">{lobby.code}</div>
            <button type="button" className="ghost" onClick={copy}>
              {copied ? '✓ Link kopiert!' : '🔗 Einladungs-Link kopieren'}
            </button>
          </div>

          <div className="field">
            <label>
              Spieler ({lobby.players.length}/8)
              {!connected && <span className="conn-warn"> · Verbindung wird wiederhergestellt …</span>}
            </label>
            <ul className="lobby-players">
              {lobby.players.map((p, i) => (
                <li key={p.id} className="lobby-player">
                  <span className="dot" style={{ background: playerColor(i) }} />
                  <span className="lobby-name">{p.name}</span>
                  {p.id === lobby.hostId && <span className="host-badge">Host</span>}
                  <span className={'presence-dot' + (p.connected ? ' on' : '')} title={p.connected ? 'verbunden' : 'getrennt'} />
                </li>
              ))}
            </ul>
            {lobby.players.length < 2 && (
              <p className="lobby-hint">Warte auf weitere Spieler … (mindestens 2)</p>
            )}
          </div>

          {isHost && (
            <div className="field">
              <label htmlFor="lobby-target">Ziel-Punktzahl</label>
              <input
                id="lobby-target" type="number" min={MIN_BANK} step="250" value={lobby.target}
                onChange={e => {
                  const v = parseInt(e.target.value, 10);
                  if (Number.isFinite(v) && v >= MIN_BANK) onSetTarget(v);
                }}
              />
            </div>
          )}
          {!isHost && <p className="lobby-hint">Ziel: {fmt(lobby.target)} Punkte · der Host startet das Spiel</p>}

          {isHost ? (
            <button
              type="button" className="primary big" disabled={lobby.players.length < 2}
              onClick={onStart}
            >Spiel starten 🎲</button>
          ) : (
            <p className="lobby-hint">⏳ Warten auf den Host …</p>
          )}
          <button type="button" className="ghost" onClick={onLeave}>🚪 Lobby verlassen</button>
        </div>

        <button type="button" className="link-btn" onClick={onOpenRules}>📜 Spielregeln ansehen</button>
      </div>
    </section>
  );
}
