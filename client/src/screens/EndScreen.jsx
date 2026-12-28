import { fmt } from '@5er1er/shared';
import { playerColor } from '../lib/dice.js';

// Sieger-Bildschirm (Offline & Online)
export default function EndScreen({ game, onRematch, onNewSetup, rematchLabel, note }) {
  const w = game.players[game.winner];
  const scores = game.players
    .map((p, i) => ({ ...p, i }))
    .sort((a, b) => b.total - a.total);

  return (
    <section className="screen active" id="end-screen">
      <div className="end-wrap">
        <div className="trophy">🏆</div>
        <h1>{w.name} gewinnt! 🎉</h1>
        <p>Ziel: {fmt(game.target)} Punkte · {game.round} {game.round === 1 ? 'Runde' : 'Runden'}</p>
        <ol className="final-scores">
          {scores.map((p, rank) => (
            <li key={p.i} className={p.i === game.winner ? 'winner' : ''}>
              <span className="rank">{rank + 1}.</span>
              <span className="fname">
                <span className="dot" style={{ background: playerColor(p.i) }} /> {p.name}
              </span>
              <span className="fscore">{fmt(p.total)}</span>
            </li>
          ))}
        </ol>
        <div className="end-actions">
          {onRematch && <button type="button" className="primary big" onClick={onRematch}>{rematchLabel || 'Nochmal spielen'}</button>}
          {onNewSetup && <button type="button" className="ghost big" onClick={onNewSetup}>Neues Spiel einrichten</button>}
        </div>
        {note && <p className="end-note">{note}</p>}
      </div>
    </section>
  );
}
