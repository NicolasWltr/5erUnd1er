async page => {
  const results = [];
  const ok = (label, cond) => results.push((cond ? 'ok   ' : 'FAIL ') + label);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const BASE = 'http://localhost:5173'; // Dev-Setup: Vite + Socket-Proxy zum Server :3000

  // Fehler-Sammler + alte Kontexte aufräumen
  const errors = [];
  page.on('pageerror', e => errors.push('HOST: ' + e.message));
  const browser = page.context().browser();
  for (const c of browser.contexts()) {
    if (c !== page.context()) { for (const p of c.pages()) await p.close().catch(() => {}); await c.close().catch(() => {}); }
  }

  const guestCtx = await browser.newContext();
  const guest = await guestCtx.newPage();
  guest.on('pageerror', e => errors.push('GAST: ' + e.message));

  const read = (pg, fn) => pg.evaluate(fn).catch(() => null);
  const click = async (pg, sel) => {
    try { await pg.locator(sel).click({ timeout: 3000 }); return true; } catch { return false; }
  };

  /* ---- Host erstellt Lobby ---- */
  await page.goto(BASE);
  await click(page, 'text=🌐 Online-Spiel erstellen');
  await page.fill('#online-name', 'Host');
  await page.fill('#online-target', '500');
  await click(page, 'text=Lobby erstellen 🎲');
  let code = null;
  for (let i = 0; i < 50 && !code; i++) {
    code = await read(page, () => (document.querySelector('.code-display') || {}).textContent);
    if (code) code = code.trim();
    if (!code) await sleep(100);
  }
  ok('Game-Code angezeigt (5 Zeichen)', /^[A-Z2-9]{5}$/.test(code || ''));

  /* ---- Gast kommt per Deep-Link (?code=) ---- */
  await guest.goto(BASE + '/?code=' + code);
  for (let i = 0; i < 50; i++) { if (await guest.locator('#join-code').count()) break; await sleep(100); }
  ok('Deep-Link füllt Code vor', (await read(guest, () => document.querySelector('#join-code')?.value)) === code);
  await guest.fill('#join-name', 'Gast');
  await click(guest, 'text=Beitreten 🎲');

  let hostCount = 0;
  for (let i = 0; i < 50; i++) {
    hostCount = await read(page, () => document.querySelectorAll('.lobby-player').length);
    if (hostCount === 2) break;
    await sleep(100);
  }
  ok('Host sieht 2 Spieler in der Lobby', hostCount === 2);
  let guestCode = null;
  for (let i = 0; i < 50; i++) {
    guestCode = await read(guest, () => (document.querySelector('.code-display') || {}).textContent);
    if (guestCode) break;
    await sleep(100);
  }
  ok('Gast sieht Lobby-Code', guestCode === code);

  /* ---- Gast ist nicht Host: kein Start-Button ---- */
  const guestLobby = await read(guest, () => ({
    start: !!Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Spiel starten')),
    wait: (document.querySelector('.lobby-hint') || {}).textContent || '',
  }));
  ok('Gast hat keinen Start-Button', guestLobby && guestLobby.start === false);
  ok('Gast wartet auf Host', !!(guestLobby && guestLobby.wait.includes('Host')));

  /* ---- Host startet ---- */
  await click(page, 'text=Spiel starten 🎲');

  /* ---- Beide spielen adaptiv bis zum Ende ---- */
  const stateOf = pg => read(pg, () => {
    const q = s => document.querySelector(s);
    return {
      end: !!q('#end-screen .trophy'),
      endTitle: q('#end-screen h1') ? q('#end-screen h1').textContent : null,
      note: q('.end-note') ? q('.end-note').textContent : null,
      autoselect: !!q('[data-action="autoselect"]'),
      bank: !!q('[data-action="bank"]'),
      bankDisabled: q('[data-action="bank"]') ? q('[data-action="bank"]').disabled : null,
      next: !!q('[data-action="next"]'),
      waiting: !!q('.bank-hint'),
      dice: document.querySelectorAll('#dice-area .die').length,
      banner: q('.turn-banner') ? q('.turn-banner').textContent.trim() : null,
    };
  });

  const step = async pg => {
    const s = await stateOf(pg);
    if (!s) return 'dead';
    if (s.end) return 'end';
    if (s.autoselect) {
      if (!await click(pg, '[data-action="autoselect"]')) return 'wait';
      if (!await click(pg, '[data-action="confirm"]')) return 'wait';
      return 'acted';
    }
    if (s.bank) {
      if (s.bankDisabled) return (await click(pg, '[data-action="rollagain"]')) ? 'acted' : 'wait';
      return (await click(pg, '[data-action="bank"]')) ? 'acted' : 'wait';
    }
    if (s.next) return (await click(pg, '[data-action="next"]')) ? 'acted' : 'wait';
    return 'wait';
  };

  const started = Date.now();
  let hostEnd = null, guestEnd = null, stallStart = null;
  while (Date.now() - started < 120000) {
    const a = await step(page);
    const b = await step(guest);
    if (a === 'end' || b === 'end') {
      // kurz warten, bis beide den Endscreen haben
      for (let i = 0; i < 30; i++) {
        hostEnd = await stateOf(page);
        guestEnd = await stateOf(guest);
        if (hostEnd?.end && guestEnd?.end) break;
        await step(a === 'end' ? guest : page);
        await sleep(100);
      }
      break;
    }
    if (a === 'wait' && b === 'wait') {
      if (!stallStart) stallStart = Date.now();
      if (Date.now() - stallStart > 9000) {
        const sh = await stateOf(page), sg = await stateOf(guest);
        results.push('STALL: ' + JSON.stringify(sh) + ' | ' + JSON.stringify(sg));
        break;
      }
    } else stallStart = null;
    await sleep(80);
  }
  ok('Spiel endet automatisch', !!(hostEnd && hostEnd.end));
  ok('Beide sehen denselben Sieger', !!(hostEnd && guestEnd && hostEnd.endTitle === guestEnd.endTitle && /gewinnt/.test(hostEnd.endTitle || '')));
  ok('Gast wartet auf Host-Revanche', !!(guestEnd && guestEnd.note && guestEnd.note.includes('Warten auf den Host')));

  /* ---- Revanche (nur Host) ---- */
  let rematchOk = false;
  if (hostEnd && hostEnd.end) {
    await click(page, 'text=🔄 Neues Spiel starten');
    for (let i = 0; i < 60; i++) {
      const sh = await stateOf(page), sg = await stateOf(guest);
      if ((sh && sh.dice === 6) && (sg && sg.dice === 6)) { rematchOk = true; break; }
      await sleep(150);
    }
  }
  ok('Revanche: beide zurück am Tisch', rematchOk);

  /* ---- Reload mit Token: Gast landet per Resume zurück im Spiel ---- */
  let resumeOk = false;
  if (rematchOk) {
    await guest.goto(BASE + '/?code=' + code);
    for (let i = 0; i < 60; i++) {
      const sg = await stateOf(guest);
      if (sg && sg.dice === 6) { resumeOk = true; break; }
      await sleep(150);
    }
  }
  ok('Reload + Resume bringt Gast zurück ins Spiel', resumeOk);

  ok('Keine JS-Fehler (' + errors.length + ')', errors.length === 0);
  if (errors.length) results.push('  Fehler: ' + errors.slice(0, 3).join(' | ').slice(0, 300));

  await guestCtx.close().catch(() => {});
  return results.join('\n');
}
