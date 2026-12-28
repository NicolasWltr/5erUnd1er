// Hauptmenü: Offline-Hot-Seat oder Online mit Game-Codes
export default function MenuScreen({ onOffline, onOnlineCreate, onOnlineJoin, onOpenRules }) {
  return (
    <section className="screen active" id="menu-screen">
      <div className="setup-wrap">
        <header className="setup-header">
          <div className="logo">🎲</div>
          <h1>5er &amp; 1er</h1>
          <p className="subtitle">
            Das Würfelspiel mit Combos, Blitzen &amp; Nervenkitzel –<br />
            offline am einem Gerät oder online mit Freunden.
          </p>
        </header>

        <div className="card setup-card menu-card">
          <button type="button" className="primary big menu-btn" onClick={onOffline}>
            🎮 Offline spielen
            <span className="menu-sub">Gemeinsam an einem Gerät · Hot-Seat</span>
          </button>
          <button type="button" className="primary big menu-btn" onClick={onOnlineCreate}>
            🌐 Online-Spiel erstellen
            <span className="menu-sub">Game-Code zum Teilen</span>
          </button>
          <button type="button" className="primary big menu-btn" onClick={onOnlineJoin}>
            🔑 Online-Spiel beitreten
            <span className="menu-sub">Mit Game-Code einladen lassen</span>
          </button>
        </div>

        <button type="button" className="link-btn" onClick={onOpenRules}>📜 Spielregeln ansehen</button>
      </div>
    </section>
  );
}
