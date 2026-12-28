import { useEffect, useRef, useState } from 'react';
import MenuScreen from './screens/MenuScreen.jsx';
import OfflineSetupScreen from './screens/OfflineSetupScreen.jsx';
import EndScreen from './screens/EndScreen.jsx';
import GameScreen from './components/GameScreen.jsx';
import RulesModal from './components/RulesModal.jsx';
import useOfflineGame from './hooks/useOfflineGame.js';

export default function App() {
  const [screen, setScreen] = useState('menu'); // menu | setup | game
  const [setupPlayers, setSetupPlayers] = useState(['Spieler 1', 'Spieler 2']);
  const [target, setTarget] = useState(5000);
  const [lastStart, setLastStart] = useState(null); // { names, target }
  const [rulesOpen, setRulesOpen] = useState(false);
  const [restartArmed, setRestartArmed] = useState(false);
  const armTimer = useRef(null);
  const offline = useOfflineGame();

  useEffect(() => () => clearTimeout(armTimer.current), []);

  const startOffline = (names, tgt) => {
    setLastStart({ names, target: tgt });
    offline.start(names, tgt);
    setScreen('game');
  };

  // Neustart mit Zwei-Schritt-Bestätigung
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

  const game = offline.game;
  const finished = game && game.status === 'finished';

  return (
    <>
      {screen === 'menu' && (
        <MenuScreen
          onOffline={() => setScreen('setup')}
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

      {screen === 'game' && game && !finished && (
        <GameScreen
          game={game}
          selected={offline.selected}
          rolling={offline.rolling}
          message={offline.message}
          canAct={offline.canAct}
          waitingFor={offline.waitingFor}
          onToggle={offline.toggle}
          onAutoSelect={offline.autoSelect}
          onConfirm={offline.confirm}
          onBank={offline.bank}
          onRollAgain={offline.rollAgain}
          onNext={offline.next}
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

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </>
  );
}
