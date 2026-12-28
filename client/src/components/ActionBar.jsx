import { fmt } from '@5er1er/shared';

// Aktionsleiste: Buttons je Phase (oder Warte-Hinweis, wenn man nicht dran ist)
export default function ActionBar({
  phase, selection, fullTake, selectedAll, diceLeft, bankInfo, nextLabel, waitingFor,
  onConfirm, onAutoSelect, onBank, onRollAgain, onNext,
}) {
  if (waitingFor) {
    return (
      <div className="action-bar">
        <span className="bank-hint">⏳ Warten auf {waitingFor} …</span>
      </div>
    );
  }

  if (phase === 'select') {
    const ok = selection.valid && selection.score > 0 && (!fullTake || selectedAll);
    return (
      <div className="action-bar" id="action-bar">
        <button
          type="button" className="primary" data-action="confirm" disabled={!ok}
          title={fullTake && !selectedAll ? 'Alle Würfel dieses Wurfs können genutzt werden – du musst alle nehmen!' : undefined}
          onClick={onConfirm}
        >
          ✓ Auswahl behalten{ok ? ` (+${fmt(selection.score)})` : ''}
        </button>
        <button type="button" className="ghost" data-action="autoselect" onClick={onAutoSelect}>
          ✨ Beste Auswahl
        </button>
        {fullTake && (
          <span className="bank-hint">
            {selectedAll ? '🔁 Alle genommen – es geht mit 6 neuen Würfeln weiter!' : 'ℹ️ Alle Würfel können genutzt werden – du musst alle nehmen!'}
          </span>
        )}
      </div>
    );
  }

  if (phase === 'decide') {
    return (
      <div className="action-bar" id="action-bar">
        <button
          type="button" className="primary" data-action="bank"
          disabled={!bankInfo.ok} title={bankInfo.reason || undefined} onClick={onBank}
        >
          🏦 Festschreiben
        </button>
        <button type="button" className="ghost" data-action="rollagain" onClick={onRollAgain}>
          🎲 Weiter würfeln · {diceLeft} Würfel
        </button>
        {!bankInfo.ok && <span className="bank-hint">ℹ️ {bankInfo.reason}</span>}
      </div>
    );
  }

  if (phase === 'blitz' || phase === 'done') {
    return (
      <div className="action-bar" id="action-bar">
        <button type="button" className="primary" data-action="next" onClick={onNext}>
          Weiter → {nextLabel}
        </button>
      </div>
    );
  }

  return <div className="action-bar" id="action-bar" />;
}
