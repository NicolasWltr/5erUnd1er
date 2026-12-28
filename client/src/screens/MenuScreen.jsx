// Hauptmenü: Offline-Hot-Seat (Online-Modus wird in Schritt 2 ergänzt)
export default function MenuScreen({ onOffline, onOpenRules }) {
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
          <div className="menu-soon">🌐 Online-Modus mit Game-Codes – folgt</div>
        </div>

        <button type="button" className="link-btn" onClick={onOpenRules}>📜 Spielregeln ansehen</button>
      </div>
    </section>
  );
}
