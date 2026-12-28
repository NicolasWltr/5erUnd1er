import { PIP_LAYOUT } from '../lib/dice.js';

export default function Die({ face, mini = false, index, className = '', disabled, onClick, ariaLabel }) {
  const pips = (PIP_LAYOUT[face] || []).map(([r, c], k) => (
    <span key={k} className="pip" style={{ gridArea: `${r} / ${c}` }} />
  ));
  if (mini) return <span className={mini ? 'mini-die' : 'die'}>{pips}</span>;
  return (
    <button
      type="button"
      className={'die' + (className ? ' ' + className : '')}
      aria-label={ariaLabel || ('Würfel ' + face)}
      data-index={index}
      style={{ '--i': index }}
      disabled={disabled}
      onClick={onClick}
    >
      {pips}
    </button>
  );
}
