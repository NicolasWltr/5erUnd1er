import { useState } from 'react';
import { MIN_BANK } from '@5er1er/shared';

// Online: Lobby erstellen (Name + Ziel)
export default function OnlineCreateScreen({ onCreate, onBack, onOpenRules }) {
  const [name, setName] = useState('');
  const [target, setTarget] = useState(5000);

  return (
    <section className="screen active">
      <div className="setup-wrap">
        <header className="setup-header">
          <div className="logo">🌐</div>
          <h1>Online-Spiel erstellen</h1>
          <p className="subtitle">Du bekommst einen Game-Code,<br />den du mit deinen Freunden teilst.</p>
        </header>

        <div className="card setup-card">
          <div className="field">
            <label htmlFor="online-name">Dein Name</label>
            <input
              id="online-name" type="text" maxLength={18} value={name}
              placeholder="z. B. Nicolas" onChange={e => setName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="online-target">Ziel-Punktzahl</label>
            <input
              id="online-target" type="number" min={MIN_BANK} step="250" value={target}
              onChange={e => setTarget(parseInt(e.target.value, 10) || MIN_BANK)}
            />
            <div className="preset-row">
              {[2000, 5000, 10000].map(t => (
                <button key={t} type="button" className="preset" onClick={() => setTarget(t)}>
                  {t.toLocaleString('de-DE')}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button" className="primary big"
            onClick={() => onCreate(name.trim() || 'Spieler', target)}
          >Lobby erstellen 🎲</button>
          <button type="button" className="ghost" onClick={onBack}>← Zurück</button>
        </div>
        <button type="button" className="link-btn" onClick={onOpenRules}>📜 Spielregeln ansehen</button>
      </div>
    </section>
  );
}
