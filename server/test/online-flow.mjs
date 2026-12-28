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
  const socket = io(URL, { transports: ['websocket'] });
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

  guest.emit('join', { code: sessionH.code, name: 'Gast' });
  const guestJoined = await withTimeout(guest.wait('joined'), 5000, 'join');
  ok('Gast beigetreten (andere ID)', guestJoined.playerId !== hostJoined.playerId);
  const sessionG = { code: guestJoined.code, token: guestJoined.token, playerId: guestJoined.playerId };

  const lobby2 = await withTimeout(host.wait('lobby', p => p.players.length === 2), 5000, 'lobby 2 Spieler');
  ok('Lobby zeigt 2 Spieler', lobby2.players.length === 2);

  // Nicht-Host darf nicht starten
  guest.emit('start', { code: sessionH.code, token: sessionG.token });
  const denied = await withTimeout(guest.wait('error'), 5000, 'start verweigert');
  ok('Start nur für Host', denied.message.includes('Host'));

  // Fremder darf nicht handeln
  let autoOn = true;
  autoplay(host, sessionH, () => autoOn);
  autoplay(guest, sessionG, () => autoOn);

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
  const finishedP = Promise.all([
    host.wait('state', p => p.state.status === 'finished'),
    guest.wait('state', p => p.state.status === 'finished'),
  ]);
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
  await sleep(200);
  return results;
};

run()
  .then(r => { console.log(r.join('\n')); process.exit(r.some(l => l.startsWith('FAIL')) ? 1 : 0); })
  .catch(e => { console.error('ERROR:', e.message); console.log(results.join('\n')); process.exit(1); });
