import { fmt } from '@5er1er/shared';
import { playerColor } from '../lib/dice.js';
import Scoreboard from './Scoreboard.jsx';
import LogPanel from './LogPanel.jsx';
import Tray from './Tray.jsx';
import DiceArea from './DiceArea.jsx';
import ActionBar from './ActionBar.jsx';

const DICE_LABELS = t => ({
  rolling: 'Die Würfel fallen …',
  select: 'Tippe Würfel an, um sie zu behalten',
  hotdice: 'Vollbild! Alle 6 Würfel sind weg …',
  decide: 'Noch im Spiel: ' + t.dice.length + ' Würfel',
  blitz: 'Kein Wurf bringt Punkte',
  done: '',
  idle: '',
}[t.phase] || '');

const NO_SELECTION = { valid: false, score: 0, parts: [] };
const NO_BANK = { ok: false, reason: '' };

// Reine Anzeige: Alle Bewertungen (Vorschau, Pflicht-Vollnahme, Festschreiben,
// Spielerwechsel) kommen vorberechnet vom Server (view) – hier wird nichts
// mehr gerechnet, nur noch gerendert.
function SelectionInfo({ preview }) {
  if (!preview) return null;
  if (preview.valid && preview.score > 0) {
    return (
      <div className="selection-info">
        <span className="sel-points">Auswahl: {fmt(preview.score)} Punkte</span>
        {preview.parts.map((p, i) => (
          <span key={i} className="chip">{p.label} · <b>{fmt(p.points)}</b></span>
        ))}
      </div>
    );
  }
  return (
    <div className="selection-info">
      <span className="sel-invalid">✗ Ungültige Auswahl – alle gewählten Würfel müssen in der Wertung aufgehen</span>
    </div>
  );
}

export default function GameScreen({
  game, view, selected, rolling, pending, message, canAct, waitingFor,
  onToggle, onAutoSelect, onConfirm, onBank, onRollAgain, onNext,
  onOpenRules, onRestart, onLeave, restartArmed,
}) {
  const t = game.turn;
  const busy = rolling || pending; // Animation oder Aktion unterwegs
  const v = view || {};
  const previews = v.previews || null;
  const key = t && t.phase === 'select' && selected.size > 0
    ? [...selected].sort((a, b) => a - b).join(',')
    : null;
  const selection = key && previews ? (previews[key] || NO_SELECTION) : NO_SELECTION;
  const fullTake = !!(t && t.phase === 'select' && v.fullTake);

  return (
    <section className="screen active" id="game-screen">
      <header className="game-header">
        <div className="brand">🎲 5er &amp; 1er</div>
        <div className="game-meta">
          <span className="meta-chip">Runde <b>{game.round}</b></span>
          <span className="meta-chip">Ziel <b>{fmt(game.target)}</b></span>
          <button type="button" className="ghost small" onClick={onOpenRules}>📜 Regeln</button>
          {onRestart && (
            <button type="button" className="ghost small" onClick={onRestart}>
              {restartArmed ? 'Sicher? Erneut klicken' : '↺ Neues Spiel'}
            </button>
          )}
          {onLeave && <button type="button" className="ghost small" onClick={onLeave}>🚪 Verlassen</button>}
        </div>
      </header>

      <div className="game-layout">
        <Scoreboard game={game} />

        <section className="table-area">
          <div className="turn-banner">
            <span className="dot" style={{ background: playerColor(t.player) }} />
            {game.players[t.player].name} ist am Zug
          </div>
          <div className="turn-score" role="status">
            <small>Zug-Punkte</small>{fmt(t.score)}
          </div>

          <Tray tray={t.tray} />
          <div className="dice-label">{busy ? 'Die Würfel fallen …' : DICE_LABELS(t)}</div>
          <DiceArea
            dice={t.dice}
            selected={selected}
            phase={t.phase}
            rolling={rolling}
            rollId={t.rollId}
            onToggle={onToggle}
            canAct={canAct && !pending}
          />
          <SelectionInfo preview={key ? selection : null} />

          <ActionBar
            phase={busy ? 'rolling' : t.phase}
            selection={selection}
            fullTake={fullTake}
            selectedAll={selected.size === t.dice.length}
            diceLeft={t.dice.length}
            bankInfo={v.bank || NO_BANK}
            nextLabel={v.nextLabel || ''}
            waitingFor={waitingFor}
            onConfirm={onConfirm}
            onAutoSelect={onAutoSelect}
            onBank={onBank}
            onRollAgain={onRollAgain}
            onNext={onNext}
          />

          <div className="message" role="status">
            {message && message.text ? message.text : ''}
          </div>
        </section>

        <LogPanel logs={[...game.logs].reverse()} />
      </div>
    </section>
  );
}
