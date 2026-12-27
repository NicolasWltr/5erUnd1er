async page => {
  const results = [];
  const ok = (label, cond) => results.push((cond ? 'ok   ' : 'FAIL ') + label);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  async function waitPhase(phases, timeout = 6000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const ph = await ev(() => (state.turn ? state.turn.phase : null));
      if (ph && phases.includes(ph)) return ph;
      await sleep(40);
    }
    throw new Error('Timeout beim Warten auf: ' + phases.join('/'));
  }
  const setQueue = faces => ev(f => {
    window.__q = f.slice();
    Math.random = () => (window.__q.length ? (window.__q.shift() - 0.5) / 6 : 0.99);
  }, faces);
  const act = code => ev(c => (0, eval)(c), code);
  const st = () => ev(() => state.turn ? {
    phase: state.turn.phase, score: state.turn.score,
    cycle: state.turn.cycleTaken, full: state.turn.fullRolls,
    dice: state.turn.dice.length, sel: state.turn.selected.size,
  } : null);

  await page.goto('http://localhost:8734/index.html');

  /* ---- Szenario 1: Ziel 500 · P1 baut 500 · P2 blitzt ---- */
  await setQueue([5, 5, 5, 2, 3, 4]);
  await ev(() => { document.getElementById('target-input').value = '500'; document.getElementById('start-game').click(); });
  ok('S1: Spiel-Screen aktiv', await ev(() => document.getElementById('game-screen').classList.contains('active')));

  await setQueue([5, 5, 5, 2, 3, 4]);
  await waitPhase(['select']);
  await act('autoSelect(); confirmSelection();');
  await waitPhase(['decide']);
  let s = await st();
  ok('S1: P1 500 P., 3 behalten, 3 übrig', s.score === 500 && s.cycle === 3 && s.dice === 3);
  ok('S1: Bank erlaubt', (await act('bankEligible().ok')) === true);
  await act('bank();');
  ok('S1: P1 hat 500 gesamt', await ev(() => state.players[0].total === 500));
  ok('S1: Endgame ausgelöst', await ev(() => state.endgame === true));
  await setQueue([2, 3, 4, 6, 2, 3]);
  await act('nextPlayer();');
  await waitPhase(['blitz']);
  ok('S1: P2 Blitz', (await st()).phase === 'blitz');
  await act('nextPlayer();');
  await sleep(250);
  ok('S1: Sieger Spieler 1', await ev(() =>
    document.getElementById('end-screen').classList.contains('active') &&
    document.getElementById('winner-title').textContent.includes('Spieler 1')));

  /* ---- Szenario 2: Straße -> Vollbild -> 3-Würfel-Regel ---- */
  await setQueue([1, 2, 3, 4, 5, 6]);
  await ev(() => { state.target = 3000; });
  await ev(() => { document.getElementById('rematch').click(); });

  await waitPhase(['select']);
  await act('autoSelect();');
  ok('S2: Auto erkennt Straße (6)', (await st()).sel === 6);
  await setQueue([3, 3, 3, 1, 2, 4]); // Warteschlange für den Zwangs-6er-Wurf
  await act('confirmSelection();');
  await waitPhase(['rolling']);
  s = await st();
  ok('S2: Vollbild -> Zwangs-6er-Wurf', s.full === 2 && s.dice === 6 && s.score === 2000);

  await waitPhase(['select']);
  await act('window.toggleDie(3); confirmSelection();'); // nur die 1 (Index 3)
  await waitPhase(['decide']);
  s = await st();
  ok('S2: 2100 Zugpunkte (2000 + 100)', s.score === 2100 && s.cycle === 1);
  ok('S2: Bank GESPERRT (1 Würfel im Zyklus)', (await act('bankEligible().ok')) === false);

  await setQueue([5, 5, 5, 3, 3]);
  await act('rollAgain();');
  await waitPhase(['select']);
  await act('autoSelect(); confirmSelection();');
  await waitPhase(['decide']);
  s = await st();
  ok('S2: Zyklus = 4, 2600 Punkte', s.cycle === 4 && s.score === 2600);
  ok('S2: Bank offen', (await act('bankEligible().ok')) === true);
  await act('bank();');
  ok('S2: P1 2600 gesamt, kein Endgame', await ev(() => state.players[0].total === 2600 && state.endgame === false));

  // P2 blitzt (Runde 1 zu Ende, Runde 2 beginnt mit P1)
  await setQueue([2, 3, 4, 6, 2, 3]);
  await act('nextPlayer();');
  await waitPhase(['blitz']);
  await setQueue([1, 1, 1, 5, 3, 4]);
  await act('nextPlayer();');
  ok('S2: Runde 2, P1 wieder dran', await ev(() => state.round === 2 && state.current === 0));

  // Runde 2: P1: Drilling 1er + 5 = 1050 -> festschreiben
  await waitPhase(['select']);
  await act('autoSelect(); confirmSelection();');
  await waitPhase(['decide']);
  await act('bank();');
  ok('S2: P1 3650 gesamt, Endgame', await ev(() => state.players[0].total === 3650 && state.endgame === true));
  await setQueue([6, 6, 6, 4, 2, 3]);
  await act('nextPlayer();');

  // P2: 3x6er = 600 -> festschreiben -> 600 gesamt, Runde endet -> P1 gewinnt
  await waitPhase(['select']);
  await act('autoSelect(); confirmSelection();');
  await waitPhase(['decide']);
  await act('bank();');
  ok('S2: P2 600 gesamt', await ev(() => state.players[1].total === 600));
  await act('nextPlayer();');
  await sleep(250);
  ok('S2: End-Screen, Spieler 1 gewinnt', await ev(() =>
    document.getElementById('end-screen').classList.contains('active') &&
    document.getElementById('winner-title').textContent.includes('Spieler 1')));

  return results.join('\n');
}
