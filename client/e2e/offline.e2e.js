async page => {
  const results = [];
  const ok = (label, cond) => results.push((cond ? 'ok   ' : 'FAIL ') + label);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // Deterministische Würfel: Queue setzen, BEVOR ein Wurf ausgelöst wird.
  // Die Logik läuft auf dem Server – die Queue wird mit der nächsten Aktion
  // mitgeschickt (wirksam nur, wenn der Server mit E2E_RIGGED=1 läuft).
  const setQueue = faces => ev(f => { window.__5er1er.rigDice(f); }, faces);

  const text = sel => ev(s => { const el = document.querySelector(s); return el ? el.textContent : null; }, sel);
  const click = sel => page.click(sel);
  const texts = sel => ev(s => Array.from(document.querySelectorAll(s)).map(e => e.textContent), sel);

  // Warten bis: Würfel wählbar ODER Blitz/Weiter ODER Endscreen
  async function waitReady(timeout = 8000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const r = await ev(() => ({
        dice: document.querySelectorAll('#dice-area .die:not([disabled])').length,
        next: !!document.querySelector('[data-action="next"]'),
        end: !!document.querySelector('#end-screen .trophy'),
      }));
      if (r.dice > 0 || r.next || r.end) return r;
      await sleep(50);
    }
    throw new Error('Timeout: kein spielbarer Zustand');
  }

  const waitSel = async (sel, timeout = 8000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      if (await page.locator(sel).count() > 0) return;
      await sleep(50);
    }
    throw new Error('Timeout beim Warten auf ' + sel);
  };

  await page.goto('http://localhost:5173/');

  /* ---- Szenario 1: Ziel 500 · P1 nimmt 3×5 · P2 blitzt · P1 gewinnt ---- */
  ok('S1: Menü sichtbar', await text('.menu-btn') === '🎮 Offline spielenGemeinsam an einem Gerät · Hot-Seat' || (await text('.menu-btn')).includes('Offline spielen'));
  await click('.menu-btn');
  await waitSel('#target-input');
  await page.fill('#target-input', '500');
  await setQueue([5, 5, 5, 2, 3, 4]);
  await click('text=Spiel starten 🎲');
  let r = await waitReady();
  ok('S1: 6 wählbare Würfel', r.dice === 6);

  await click('[data-action="autoselect"]');
  ok('S1: Auswahl 500 Punkte', (await text('.selection-info') || '').includes('500'));
  await click('[data-action="confirm"]');
  await waitSel('[data-action="bank"]');
  ok('S1: Festschreiben möglich', !(await page.locator('[data-action="bank"]').isDisabled()));
  await click('[data-action="bank"]');
  await waitSel('[data-action="next"]');
  ok('S1: Weiter-Button nennt Spieler 2', (await text('[data-action="next"]') || '').includes('Spieler 2'));
  ok('S1: Spielstand 500', (await texts('.score-row')).some(t => t.includes('Spieler 1') && t.includes('500')));

  await setQueue([2, 3, 4, 6, 2, 3]);
  await click('[data-action="next"]');
  r = await waitReady();
  ok('S1: P2 Blitz (keine wählbaren Würfel)', r.next === true && r.dice === 0);
  ok('S1: Blitz-Meldung', (await text('.message') || '').includes('Blitz'));

  await click('[data-action="next"]');
  await waitSel('#end-screen .trophy');
  ok('S1: Sieger Spieler 1', (await text('#end-screen h1') || '').includes('Spieler 1'));

  /* ---- Szenario 2: Straße -> Vollbild -> 3-Würfel-Regel ---- */
  await click('text=Neues Spiel einrichten');
  await waitSel('#target-input');
  await page.fill('#target-input', '3000');
  await setQueue([1, 2, 3, 4, 5, 6]);
  await click('text=Spiel starten 🎲');
  r = await waitReady();
  ok('S2: 6 wählbare Würfel', r.dice === 6);

  await click('[data-action="autoselect"]');
  ok('S2: Straße erkannt (2000)', (await text('.selection-info') || '').includes('2.000'));
  await setQueue([3, 3, 3, 1, 2, 4]); // Queue für den Zwangs-Neuwurf
  await click('[data-action="confirm"]');
  r = await waitReady(9000); // hotdice-Verzögerung + Animation
  ok('S2: Zwangs-6er-Wurf erfolgt', r.dice === 6);
  ok('S2: Hinweis Neuer 6er-Wurf', (await text('.message') || '').includes('Neuer 6er-Wurf'));

  await click('#dice-area .die[data-index="3"]'); // nur die 1 nehmen
  await click('[data-action="confirm"]');
  await waitSel('[data-action="bank"]');
  ok('S2: Bank GESPERRT (3-Würfel-Regel)', await page.locator('[data-action="bank"]').isDisabled());
  ok('S2: Sperr-Grund genannt', (await text('[data-action="bank"]') || '').length >= 0 &&
    (await text('.action-bar') || '').includes('mindestens 3'));

  await setQueue([5, 5, 5, 3, 3]);
  await click('[data-action="rollagain"]');
  r = await waitReady();
  ok('S2: 5 Würfel neu gewürfelt', r.dice === 5);

  await click('[data-action="autoselect"]');
  await click('[data-action="confirm"]');
  await waitSel('[data-action="bank"]');
  ok('S2: Bank offen', !(await page.locator('[data-action="bank"]').isDisabled()));
  await click('[data-action="bank"]');
  await waitSel('[data-action="next"]');
  ok('S2: Spieler 1 hat 2.600', (await texts('.score-row')).some(t => t.includes('Spieler 1') && t.includes('2.600')));

  /* ---- Szenario 3: Pflicht-Vollnahme (1,5,1,5,1,5 -> alle nehmen) ---- */
  await click('text=↺ Neues Spiel');            // Neustart-Falle (Doppelklick)
  await click('text=Sicher? Erneut klicken');
  await waitSel('#target-input');
  await page.fill('#target-input', '5000');
  await setQueue([1, 5, 1, 5, 1, 5, 2, 3, 4, 6, 2, 3]);
  await click('text=Spiel starten 🎲');
  r = await waitReady();
  ok('S3: 6 wählbare Würfel', r.dice === 6);
  ok('S3: Pflicht-Hinweis sichtbar', (await text('.action-bar') || '').includes('musst alle nehmen'));

  await click('#dice-area .die[data-index="0"]'); // nur eine 1 wählen (Teilwahl)
  ok('S3: Teilwahl gesperrt (Confirm aus)', await page.locator('[data-action="confirm"]').isDisabled());

  await click('[data-action="autoselect"]'); // Beste Auswahl = alle
  ok('S3: Confirm frei nach Vollwahl', !(await page.locator('[data-action="confirm"]').isDisabled()));
  await click('[data-action="confirm"]');
  await sleep(300); // Hotdice-Phase vor dem Zwangs-Neuwurf lesen
  ok('S3: Vollnahme gewertet (1.500 im Tray)', (await text('.tray-wrap') || '').includes('1.500'));
  ok('S3: Vollbild-Phase (alle 6 genommen)', (await text('.dice-label') || '').includes('Vollbild'));
  r = await waitReady(9000); // hotdice-Verzögerung + Animation -> Zwangs-Neuwurf (2,3,4,6,2,3)
  ok('S3: Zwangs-Neuwurf endet im Blitz', r.next === true && r.dice === 0);

  return results.join('\n');
}
