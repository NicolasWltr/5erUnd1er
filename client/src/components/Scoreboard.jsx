import { fmt } from '@5er1er/shared';
import { playerColor } from '../lib/dice.js';

export default function Scoreboard({ game }) {
  const { players, current, turn, endgame, playing, target } = game;
  return (
    <aside className="panel scoreboard-panel">
      <h3>Spielstand</h3>
      <ol>
        {players.map((p, i) => {
          const isTurn = turn && turn.player === i;
          const pct = Math.min(100, Math.round(p.total / target * 100));
          return (
            <li
              key={i}
              className={'score-row' + (i === current && turn ? ' current' : '') +
                (endgame && !playing.includes(i) ? ' score-out' : '')}
            >
              <div className="score-row-top">
                <span className="dot" style={{ background: playerColor(i) }} />
                <span className="score-name">{p.name}</span>
                <span className="score-total">{fmt(p.total)}</span>
              </div>
              {isTurn && turn.score > 0 && <span className="score-turn">+{fmt(turn.score)} im Zug</span>}
              <div className="score-bar"><i style={{ width: pct + '%' }} /></div>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
