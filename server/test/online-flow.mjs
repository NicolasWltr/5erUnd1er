// Online-Integrationstest: 2 Socket-Clients spielen ein komplettes Spiel über den Server.
// Lauf: node server/test/online-flow.mjs   (Server muss auf :3000 laufen)
import { io } from 'socket.io-client';
import { bestTakeIndices, bankEligible, MIN_BANK } from '@5er1er/shared';

const URL = 'http://localhost:3000/game';
const results = [];
const ok = (label, cond) => { results.push((cond ? 'ok   ' : 'FAIL ') + label); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const withTimeout = (p, ms, what) => Promise.race([
  p, sleep(ms).then(() => { throw new Error('Timeout: ' + what); }),
]);

function makeClient(name) {
  const socket = io(URL, { transports: ['websocket'], path: '/api/socket.io' });
  const listeners = new Map();
  const waiters = new Map();
  socket.onAny((event, payload) => {
    (listeners.get(event) || []).forEach(fn => fn(payload));
    const ws = waiters.get(event) || [];
    waiters.set(event, ws.filter(w => !w(payload)));
  });
  return {
    name,
    socket,
    on: (event, fn) => {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(fn);
    },
    wait: (event, pred = () => true) => new Promise(resolve => {
      const w = payload => { if (pred(payload)) resolve(payload); };
      const ws = waiters.get(event) || [];
      ws.push(w);
      waiters.set(event, ws);
    }),
    emit: (event, payload) => socket.emit(event, payload),
    close: () => socket.close(),
  };
}

// Auto-Spieler: handelt automatisch, wenn er am Zug ist
function autoplay(c, session, active) {
  c.on('state', payload => {
    if (!active()) return;
    const { state } = payload;
    if (state.status === 'finished') return;
    if (state.players[state.current].id !== session.playerId) return;
    const t = state.turn;
    if (!t) return;
    const send = action => c.emit('action', { code: session.code, token: session.token, action });
    setTimeout(() => {
      if (t.phase === 'select') {
        send({ type: 'confirm', indices: bestTakeIndices(t.dice) });
      } else if (t.phase === 'hotdice') {
        send({ type: 'roll' });
      } else if (t.phase === 'decide') {
        if (t.score >= MIN_BANK && bankEligible(t).ok) send({ type: 'bank' });
        else send({ type: 'roll' });
      } else if (t.phase === 'blitz' || t.phase === 'done') {
        send({ type: 'next' });
      }
    }, 30);
  });
}

const run = async () => {
  const host = makeClient('host');
  const guest = makeClient('guest');

  host.emit('create', { name: 'Host', target: 500 });
  const hostJoined = await withTimeout(host.wait('joined'), 5000, 'create');
  ok('Lobby-Code (5 Zeichen)', typeof hostJoined.code === 'string' && hostJoined.code.length === 5);
  ok('Host ist Host', hostJoined.hostId === hostJoined.playerId);
  const sessionH = { code: hostJoined.code, token: hostJoined.token, playerId: hostJoined.playerId };

  const lobby2P = host.wait('lobby', p => p.players.length === 2); // Waiter vor dem Beitreten registrieren (Race!)
  guest.emit('join', { code: sessionH.code, name: 'Gast' });
  const guestJoined = await withTimeout(guest.wait('joined'), 5000, 'join');
  ok('Gast beigetreten (andere ID)', guestJoined.playerId !== hostJoined.playerId);
  const sessionG = { code: guestJoined.code, token: guestJoined.token, playerId: guestJoined.playerId };

  const lobby2 = await withTimeout(lobby2P, 5000, 'lobby 2 Spieler');
  ok('Lobby zeigt 2 Spieler', lobby2.players.length === 2);

  // Nicht-Host darf nicht starten
  guest.emit('start', { code: sessionH.code, token: sessionG.token });
  const denied = await withTimeout(guest.wait('error'), 5000, 'start verweigert');
  ok('Start nur für Host', denied.message.includes('Host'));

  // Fremder darf nicht handeln
  let autoOn = true;
  autoplay(host, sessionH, () => autoOn);
  autoplay(guest, sessionG, () => autoOn);

  // Waiter für das Spielende VOR dem Start registrieren (Race wie beim Lobby-Waiter)
  const finishedP = Promise.all([
    host.wait('state', p => p.state.status === 'finished'),
    guest.wait('state', p => p.state.status === 'finished'),
  ]);

  host.emit('start', { code: sessionH.code, token: sessionH.token });
  const started = await withTimeout(host.wait('state', p => p.state.status === 'playing'), 5000, 'start');
  ok('Spiel gestartet, Runde 1', started.state.round === 1 && started.state.turn.dice.length === 6);

  const first = started.state.players[started.state.current];
  const other = first.id === sessionH.playerId ? guest : host;
  const otherSession = first.id === sessionH.playerId ? sessionG : sessionH;
  other.emit('action', { code: sessionH.code, token: otherSession.token, action: { type: 'next' } });
  const notTurn = await withTimeout(other.wait('error'), 5000, 'Zug-Sperre');
  ok('Nicht am Zug -> Fehler', notTurn.message.includes('nicht am Zug'));

  // Komplettes Spiel automatisch durchspielen
  const finishedStates = await withTimeout(finishedP, 60000, 'Spielende');
  const fin = finishedStates[0].state;
  ok('Sieger ermittelt', typeof fin.winner === 'number' && fin.winner >= 0);
  ok('Sieger hat Ziel erreicht', fin.players[fin.winner].total >= 500);
  autoOn = false;

  // Verbindung trennen -> Anwesenheit
  guest.close();
  const goneP = host.wait('state', p => p.players.length === 2 && p.players[1].connected === false);
  await withTimeout(goneP, 5000, 'disconnect');
  ok('Abwesenheit übermittelt', true);

  // Resume mit Token
  const guest2 = makeClient('guest2');
  guest2.emit('resume', { code: sessionH.code, token: sessionG.token });
  const resumed = await withTimeout(guest2.wait('joined'), 5000, 'resume');
  ok('Resume mit Token', resumed.playerId === sessionG.playerId && resumed.lobby.finished);

  // Revanche (Host)
  host.emit('rematch', { code: sessionH.code, token: sessionH.token });
  const rematch = await withTimeout(host.wait('state', p => p.state.status === 'playing' && p.state.players.every(pl => pl.total === 0)), 5000, 'rematch');
  ok('Revanche: Punkte zurückgesetzt', rematch.state.round === 1);

  host.close();
  guest2.close();

  /* ---------- Local-Modus (Hot-Seat über den Server, Logik nur im Backend) ---------- */

  const lc = makeClient('local');
  lc.emit('local:create', { players: ['A', 'B'], target: 500, rigged: [5, 5, 5, 2, 3, 4] });
  const lcSessionP = lc.wait('local:session');
  const lcStateP = lc.wait('state', p => p.state.turn && p.state.turn.dice.length > 0);
  const lcSession = await withTimeout(lcSessionP, 5000, 'local:session');
  const st1 = await withTimeout(lcStateP, 5000, 'local:state');
  ok('Lokal: Spiel mit 2 Spielern gestartet', st1.state.players.length === 2 && st1.state.players[0].name === 'A');
  ok('Lokal: View mitgeschickt', !!st1.view && Array.isArray(st1.view.bestTake));
  const rigged = st1.state.turn.dice.join('') === '555234';
  if (rigged) {
    ok('Lokal: E2E-Würfel wirksam', true);
    ok('Lokal: View: beste Auswahl [0,1,2]', JSON.stringify(st1.view.bestTake) === '[0,1,2]');
    ok('Lokal: View: Vorschau 500 Punkte', st1.view.previews['0,1,2'].score === 500);
    ok('Lokal: View: keine Pflicht-Vollnahme', st1.view.fullTake === false);
    ok('Lokal: View: Auswahl-Hinweis', st1.view.message && st1.view.message.text.includes('Wähle Würfel'));
  } else {
    ok('Lokal: E2E-Rigging inaktiv (Server ohne E2E_RIGGED=1) – deterministische Checks übersprungen', true);
  }

  const lcCode = lcSession.code;
  const lcToken = lcSession.token;
  lc.emit('local:action', { code: lcCode, token: lcToken, action: { type: 'confirm', indices: [0, 1, 2] } });
  const st2 = await withTimeout(lc.wait('state', p => p.state.turn.phase === 'decide'), 5000, 'local decide');
  ok('Lokal: View: Festschreiben freigegeben', st2.view.bank.ok === true && st2.view.message === null);
  lc.emit('local:action', { code: lcCode, token: lcToken, action: { type: 'bank' } });
  const st3 = await withTimeout(lc.wait('state', p => p.state.turn.phase === 'done'), 5000, 'local bank');
  ok('Lokal: 500 Punkte festgeschrieben', st3.state.players[0].total === 500);
  ok('Lokal: View: Festgeschrieben-Meldung', st3.view.message && st3.view.message.text.includes('Festgeschrieben'));

  // Falscher Token wird abgewiesen
  lc.emit('local:action', { code: lcCode, token: 'falsch', action: { type: 'next' } });
  const badToken = await withTimeout(lc.wait('error'), 5000, 'local token');
  ok('Lokal: falscher Token abgewiesen', badToken.message.includes('Sitzung'));

  // Beitreten zur Local-Lobby nicht möglich
  const intruder = makeClient('intruder');
  intruder.emit('join', { code: lcCode, name: 'X' });
  const noJoin = await withTimeout(intruder.wait('error'), 5000, 'join local');
  ok('Lokal: Beitreten abgewiesen', noJoin.message.length > 0);
  intruder.close();

  // Queue-Kontinuität über mehrere Würfe (Initialwurf + Zwangs-Neuwurf)
  const lq = makeClient('local-queue');
  lq.emit('local:create', { players: ['Solo'], target: 5000, rigged: [1, 5, 1, 5, 1, 5, 2, 3, 4, 6, 2, 3] });
  const lqSessionP = lq.wait('local:session');
  const lqStateP = lq.wait('state', p => p.state.turn && p.state.turn.dice.length > 0);
  const lqSession = await withTimeout(lqSessionP, 5000, 'local:session (Queue)');
  const q1 = await withTimeout(lqStateP, 5000, 'local:state (Queue)');
  if (q1.state.turn.dice.join('') === '151515') {
    ok('Lokal: Queue – Initialwurf konsumiert 6', true);
    lq.emit('local:action', {
      code: lqSession.code, token: lqSession.token,
      action: { type: 'confirm', indices: [0, 1, 2, 3, 4, 5] }, // Pflicht-Vollnahme
      rigged: [2, 3, 4, 6, 2, 3],
    });
    const hotP = lq.wait('state', p => p.state.turn.phase === 'hotdice');
    const hot = await withTimeout(hotP, 5000, 'local hotdice');
    ok('Lokal: Vollnahme -> Hotdice + Meldung', hot.view.message.text.includes('Alle 6 Würfel'));
    lq.emit('local:action', {
      code: lqSession.code, token: lqSession.token,
      action: { type: 'roll' }, rigged: [2, 3, 4, 6, 2, 3],
    });
    const blitz = await withTimeout(lq.wait('state', p => p.state.turn.phase === 'blitz'), 5000, 'local blitz');
    ok('Lokal: Queue – Zwangs-Neuwurf 2,3,4,6,2,3 -> Blitz', blitz.state.turn.dice.join('') === '234623');
  } else {
    ok('Lokal: Queue-Checks übersprungen (kein E2E_RIGGED)', true);
  }

  // Dispose entfernt die Lobby endgültig
  lc.emit('local:dispose', { code: lcCode, token: lcToken });
  await sleep(200);
  const lc2 = makeClient('local2');
  lc2.emit('local:resume', { code: lcCode, token: lcToken });
  const gone = await withTimeout(lc2.wait('error'), 5000, 'resume nach dispose');
  ok('Lokal: dispose entfernt Lobby', gone.message.toLowerCase().includes('kein'));

  lc.close();
  lq.close();
  lc2.close();
  await sleep(200);
  return results;
};

run()
  .then(r => { console.log(r.join('\n')); process.exit(r.some(l => l.startsWith('FAIL')) ? 1 : 0); })
  .catch(e => { console.error('ERROR:', e.message); console.log(results.join('\n')); process.exit(1); });
