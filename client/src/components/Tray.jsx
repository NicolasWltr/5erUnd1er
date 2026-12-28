import { fmt } from '@5er1er/shared';
import Die from './Die.jsx';

export default function Tray({ tray }) {
  return (
    <div className={'tray-wrap' + (tray.length === 0 ? ' empty' : '')}>
      <span className="tray-label">Behalten</span>
      <div className="tray">
        {tray.map((group, i) => (
          <span className="tray-group" key={i}>
            {group.dice.map((d, j) => <Die key={j} face={d} mini />)}
            <span className="tray-pts">+{fmt(group.points)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
