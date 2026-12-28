import { useEffect, useState } from 'react';
import Die from './Die.jsx';
import { flickerFace } from '../lib/dice.js';

// Würfelbereich mit Roll-Animation (Flackern) während `rolling`
export default function DiceArea({ dice, selected, phase, rolling, rollId, onToggle, canAct }) {
  const [faces, setFaces] = useState(null);

  useEffect(() => {
    if (!rolling) { setFaces(null); return undefined; }
    setFaces(dice.map(() => flickerFace()));
    const id = setInterval(() => setFaces(dice.map(() => flickerFace())), 80);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolling, rollId, dice.length]);

  const interactive = phase === 'select' && !rolling && canAct;
  const show = faces || dice;

  return (
    <div className="dice-area" id="dice-area">
      {show.map((face, i) => {
        const cls = [];
        if (rolling) cls.push('rolling');
        if (interactive && selected.has(i)) cls.push('selected');
        if (!rolling && (phase === 'decide' || phase === 'done')) cls.push('dim');
        if (!rolling && phase === 'blitz') cls.push('blitzdie');
        return (
          <Die
            key={i}
            face={face}
            index={i}
            className={cls.join(' ')}
            disabled={!interactive}
            onClick={interactive ? () => onToggle(i) : undefined}
          />
        );
      })}
    </div>
  );
}
