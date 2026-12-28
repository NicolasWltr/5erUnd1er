import { useState } from 'react';

// Online: Mit Game-Code beitreten
export default function OnlineJoinScreen({ initialCode, onJoin, onBack, onOpenRules }) {
  const [code, setCode] = useState(initialCode || '');
  const [name, setName] = useState('');

  return (
    <section className="screen active">
      <div className="setup-wrap">
        <header className="setup-header">
          <div className="logo">🔑</div>
          <h1>Online-Spiel beitreten</h1>
          <p className="subtitle">Gib den 5-stelligen Game-Code ein,<br />den dir der Host mitgeteilt hat.</p>
        </header>

        <div className="card setup-card">
          <div className="field">
            <label htmlFor="join-code">Game-Code</label>
            <input
              id="join-code" className="code-input" type="text" inputMode="latin"
              maxLength={5} value={code} placeholder="ABCDE" autoCapitalize="characters"
              onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
          </div>
          <div className="field">
            <label htmlFor="join-name">Dein Name</label>
            <input
              id="join-name" type="text" maxLength={18} value={name}
              placeholder="z. B. Anna" onChange={e => setName(e.target.value)}
            />
          </div>
          <button
            type="button" className="primary big"
            disabled={code.length !== 5}
            onClick={() => onJoin(code, name.trim() || 'Spieler')}
          >Beitreten 🎲</button>
          <button type="button" className="ghost" onClick={onBack}>← Zurück</button>
        </div>
        <button type="button" className="link-btn" onClick={onOpenRules}>📜 Spielregeln ansehen</button>
      </div>
    </section>
  );
}
