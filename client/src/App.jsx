import { useEffect, useRef, useState } from 'react';
import MenuScreen from './screens/MenuScreen.jsx';
import OfflineSetupScreen from './screens/OfflineSetupScreen.jsx';
import OnlineCreateScreen from './screens/OnlineCreateScreen.jsx';
import OnlineJoinScreen from './screens/OnlineJoinScreen.jsx';
import LobbyScreen from './screens/LobbyScreen.jsx';
import EndScreen from './screens/EndScreen.jsx';
import GameScreen from './components/GameScreen.jsx';
import RulesModal from './components/RulesModal.jsx';
import useLocalGame from './hooks/useLocalGame.js';
import useOnlineGame from './hooks/useOnlineGame.js';

export default function App() {
  const [screen, setScreen] = useState('menu'); // menu | setup | game | online-create | online-join | lobby
  const [setupPlayers, setSetupPlayers] = useState(['Spieler 1', 'Spieler 2']);
  const [target, setTarget] = useState(5000);
  const [lastStart, setLastStart] = useState(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [restartArmed, setRestartArmed] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const armTimer = useRef(null);
  const local = useLocalGame();
  const online = useOnlineGame();

  useEffect(() => () => clearTimeout(armTimer.current), []);

  // ?code=XXXXX in der URL: direkt beitreten bzw. Sitzung fortsetzen
  useEffect(() => {
    const code = new URLSearchParams(location.search).get('code');
    if (!code) return;
    const up = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    if (!up) return;
    setJoinCode(up);
    setScreen(online.tryResume(up) ? 'lobby' : 'online-join');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resume fehlgeschlagen -> Join-Screen mit vorbelegtem Code
  useEffect(() => {
    if (screen === 'lobby' && !online.lobby && online.error) setScreen('online-join');
  }, [screen, online.lobby, online.error]);

  /* ---------- Lokal (Hot-Seat über den Server) ---------- */
  const startOffline = (names, tgt) => {
    setLastStart({ names, target: tgt });
    local.start(names, tgt);
    setScreen('game');
  };

  const onRestart = () => {
    if (!restartArmed) {
      setRestartArmed(true);
      clearTimeout(armTimer.current);
      armTimer.current = setTimeout(() => setRestartArmed(false), 3000);
      return;
    }
    setRestartArmed(false);
    setScreen('setup');
  };

  /* ---------- Online ---------- */
  const onlineLeave = () => {
    online.leave();
    setScreen('menu');
  };

  const onlineGame = online.game;
  const onlineStarted = !!(online.lobby && online.lobby.started && onlineGame);
  const onlinePlaying = onlineStarted && onlineGame.status === 'playing' && onlineGame.turn;
  const onlineFinished = onlineStarted && onlineGame.status === 'finished';
  const isOnlineHost = !!(online.me && online.lobby && online.me.playerId === online.lobby.hostId);

  const game = local.game;
  const finished = game && game.status === 'finished';

  return (
    <>
      {screen === 'menu' && (
        <MenuScreen
          onOffline={() => setScreen('setup')}
          onOnlineCreate={() => setScreen('online-create')}
          onOnlineJoin={() => setScreen('online-join')}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      {screen === 'setup' && (
        <OfflineSetupScreen
          players={setupPlayers}
          target={target}
          onPlayersChange={setSetupPlayers}
          onTargetChange={setTarget}
          onStart={startOffline}
          onOpenRules={() => setRulesOpen(true)}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'online-create' && (
        <OnlineCreateScreen
          onCreate={(name, tgt) => { online.create(name, tgt); setScreen('lobby'); }}
          onBack={() => setScreen('menu')}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      {screen === 'online-join' && (
        <OnlineJoinScreen
          initialCode={joinCode}
          onJoin={(code, name) => { setJoinCode(code); online.join(code, name); setScreen('lobby'); }}
          onBack={() => setScreen('menu')}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      {/* Lobby / laufendes Online-Spiel / Online-Ende */}
      {screen === 'lobby' && !onlinePlaying && !onlineFinished && (
        <LobbyScreen
          lobby={online.lobby}
          me={online.me}
          connected={online.connected}
          onStart={online.start}
          onSetTarget={online.setTarget}
          onLeave={onlineLeave}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      {screen === 'lobby' && onlinePlaying && (
        <GameScreen
          game={onlineGame}
          view={online.view}
          selected={online.selected}
          rolling={online.rolling}
          pending={online.pending}
          message={online.message}
          canAct={online.canAct}
          waitingFor={online.waitingFor}
          onToggle={online.toggle}
          onAutoSelect={online.autoSelect}
          onConfirm={online.confirm}
          onBank={online.bank}
          onRollAgain={online.rollAgain}
          onNext={online.next}
          onOpenRules={() => setRulesOpen(true)}
          onLeave={onlineLeave}
        />
      )}

      {screen === 'lobby' && onlineFinished && (
        <EndScreen
          game={onlineGame}
          onRematch={isOnlineHost ? online.rematch : null}
          onNewSetup={onlineLeave}
          rematchLabel="🔄 Neues Spiel starten"
          note={isOnlineHost ? null : '⏳ Warten auf den Host …'}
        />
      )}

      {/* Lokales Spiel (Hot-Seat) */}
      {screen === 'game' && game && !finished && (
        <GameScreen
          game={game}
          view={local.view}
          selected={local.selected}
          rolling={local.rolling}
          pending={local.pending}
          message={local.message}
          canAct={local.canAct}
          waitingFor={local.waitingFor}
          onToggle={local.toggle}
          onAutoSelect={local.autoSelect}
          onConfirm={local.confirm}
          onBank={local.bank}
          onRollAgain={local.rollAgain}
          onNext={local.next}
          onOpenRules={() => setRulesOpen(true)}
          onRestart={onRestart}
          restartArmed={restartArmed}
        />
      )}

      {screen === 'game' && finished && (
        <EndScreen
          game={game}
          onRematch={lastStart ? () => startOffline(lastStart.names, lastStart.target) : null}
          onNewSetup={() => setScreen('setup')}
        />
      )}

      {(online.error || local.error) && (
        <div className="toast">{online.error || local.error}</div>
      )}

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </>
  );
}
