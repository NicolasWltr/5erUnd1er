import { fmt, analyzeSelection, bankEligible, fullTakeAvailable } from '@5er1er/shared';
import { playerColor } from '../lib/dice.js';
import Scoreboard from './Scoreboard.jsx';
import LogPanel from './LogPanel.jsx';
import Tray from './Tray.jsx';
import DiceArea from './DiceArea.jsx';
import ActionBar from './ActionBar.jsx';

// Button-Text für den Spielerwechsel (identisch zur alten Version)
export function nextPlayerLabel(game) {
  const playing = game.playing;
  const pos = playing.indexOf(game.current);
  if (pos + 1 < playing.length) return game.players[playing[pos + 1]].name + ' ist dran';
  if (game.endgame) {
    const top = Math.max(...playing.map(i => game.players[i].total));
    const leaders = playing.filter(i => game.players[i].total === top);
    if (leaders.length === 1) return 'Siegerehrung 🏆';
    return 'Stechen: ' + game.players[leaders[0]].name + ' ist dran';
  }
  return 'Runde ' + (game.round + 1) + ': ' + game.players[playing[0]].name + ' ist dran';
}

const DICE_LABELS = t => ({
  rolling: 'Die Würfel fallen …',
  select: 'Tippe Würfel an, um sie zu behalten',
  hotdice: 'Vollbild! Alle 6 Würfel sind weg …',
  decide: 'Noch im Spiel: ' + t.dice.length + ' Würfel',
  blitz: 'Kein Wurf bringt Punkte',
  done: '',
  idle: '',
}[t.phase] || '');

function SelectionInfo({ turn, selected }) {
  if (turn.phase !== 'select' || selected.size === 0) return null;
  const values = turn.dice.filter((_, i) => selected.has(i));
  const res = analyzeSelection(values);
  if (res.valid && res.score > 0) {
    return (
      <div className="selection-info">
        <span className="sel-points">Auswahl: {fmt(res.score)} Punkte</span>
        {res.parts.map((p, i) => (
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
  game, selected, rolling, message, canAct, waitingFor,
  onToggle, onAutoSelect, onConfirm, onBank, onRollAgain, onNext,
  onOpenRules, onRestart, onLeave, restartArmed,
}) {
  const t = game.turn;
  const selection = t && t.phase === 'select'
    ? analyzeSelection(t.dice.filter((_, i) => selected.has(i)))
    : { valid: false, score: 0 };
  // Pflicht-Vollnahme: Können alle Würfel dieses Wurfs genutzt werden,
  // müssen auch alle genommen werden (Teilwahl verboten).
  const fullTake = t && t.phase === 'select' && fullTakeAvailable(t.dice);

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
          <div className="dice-label">{rolling ? 'Die Würfel fallen …' : DICE_LABELS(t)}</div>
          <DiceArea
            dice={t.dice}
            selected={selected}
            phase={t.phase}
            rolling={rolling}
            rollId={t.rollId}
            onToggle={onToggle}
            canAct={canAct}
          />
          <SelectionInfo turn={t} selected={selected} />

          <ActionBar
            phase={rolling ? 'rolling' : t.phase}
            selection={selection}
            fullTake={!!fullTake}
            selectedAll={selected.size === t.dice.length}
            diceLeft={t.dice.length}
            bankInfo={bankInfoFor(game)}
            nextLabel={nextPlayerLabel(game)}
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

const bankInfoFor = game => (game.turn ? bankEligible(game.turn) : { ok: false, reason: '' });
