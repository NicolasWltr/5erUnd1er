import { useEffect } from 'react';

export default function RulesModal({ open, onClose }) {
  useEffect(() => {
    if (!open) return;
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card">
        <button type="button" className="modal-close" aria-label="Schließen" onClick={onClose}>×</button>
        <h2>📜 Spielregeln</h2>
        <h3>Punktwerte</h3>
        <table className="score-table">
          <thead><tr><th>Wurf</th><th>Punkte</th></tr></thead>
          <tbody>
            <tr><td>Eine einzelne <b>1</b></td><td>100</td></tr>
            <tr><td>Eine einzelne <b>5</b></td><td>50</td></tr>
            <tr><td>3× 2er / 3er / 4er</td><td>200 / 300 / 400</td></tr>
            <tr><td>3× 5er</td><td>500</td></tr>
            <tr><td>3× 6er</td><td>600</td></tr>
            <tr><td>4× 5er</td><td>5.000</td></tr>
            <tr><td>5× 5er</td><td>50.000</td></tr>
            <tr><td>6× 5er</td><td>500.000</td></tr>
            <tr><td>3× 1er</td><td>1.000</td></tr>
            <tr><td>4× 1er</td><td>10.000</td></tr>
            <tr><td>5× 1er</td><td>100.000</td></tr>
            <tr><td>6× 1er</td><td>1.000.000</td></tr>
            <tr><td>Straße 1–6</td><td>2.000</td></tr>
          </tbody>
        </table>
        <p className="rules-note">
          Jeder weitere gleiche Würfel <b>verzehnfacht</b> den Wert (3× 5er = 500 → 4× 5er = 5.000 → 5× 5er = 50.000 …).
          Bei den <b>1ern</b> ist es immer das Zehnfache des normalen Schemas.
        </p>
        <h3>Spielablauf</h3>
        <ul className="rules-list">
          <li>Es werden alle <b>6 Würfel</b> geworfen.</li>
          <li>Der Spieler wählt aus, welche Würfel er <b>behalten</b> möchte. Nur Würfel, die Punkte geben, dürfen genommen werden – alle gewählten Würfel müssen in der Wertung aufgehen.</li>
          <li><b>Pflicht-Vollnahme:</b> Können <b>alle</b> gewürfelten Würfel dieses Wurfs genutzt werden (z.&nbsp;B. 1, 1, 5), müssen auch <b>alle</b> genommen werden – und es wird zwangsweise weitergewürfelt.</li>
          <li>Mit den übrigen Würfeln wird <b>erneut gewürfelt</b> – so oft du willst, bis ein Wurf <b>keine Punkte</b> mehr ergibt (<b>Blitz</b> ⚡): Dann ist der Zug vorbei und <b>alle Punkte des Zuges sind verloren</b>.</li>
          <li>Wurden <b>alle 6 Würfel</b> genommen, muss zwingend wieder mit allen 6 Würfeln weitergewürfelt werden.</li>
          <li>Festschreiben (Punkte aufs Konto) erst ab <b>350 Punkten</b> im Zug.</li>
          <li>Wurden die 6 Würfel zum <b>zweiten Mal</b> geworfen (nach einem Vollbild), kann nur festgeschrieben werden, wenn aus diesem Wurf <b>mindestens 3 Würfel</b> genommen wurden.</li>
          <li>Erreicht ein Spieler die <b>Ziel-Punktzahl</b>, wird die Runde noch zu Ende gespielt – alle bekommen gleich viele Züge. Bei Gleichstand gibt es ein <b>Stechen</b>.</li>
        </ul>
      </div>
    </div>
  );
}
