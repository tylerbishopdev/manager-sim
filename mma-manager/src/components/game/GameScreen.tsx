import { useEffect } from 'react';
import { useGameStore } from '../../store/gameStore';
import { buildScenarioDialog } from '../../services/scenarioEngine';
import type { ScenarioTemplate } from '../../types/admin';
import HubScreen from './HubScreen';
import DialogBox from './DialogBox';
import RosterPanel from './RosterPanel';
import FinancePanel from './FinancePanel';
import ScoutPanel from './ScoutPanel';
import ContractPanel from './ContractPanel';
import FightScreen from './FightScreen';

interface GameScreenProps {
  onOpenBuilder?: () => void;
  onReturnTitle?: () => void;
}

/** Root gameplay component — renders hub + overlay panels + dialog */
export default function GameScreen({ onOpenBuilder, onReturnTitle }: GameScreenProps) {
  const { gameState, manager, pushDialog } = useGameStore();

  // Wire Game Builder's "Test in Game" scenario preview seamlessly
  useEffect(() => {
    if (!gameState) return;
    const rawTest = localStorage.getItem('mma-test-scenario');
    if (!rawTest) return;
    localStorage.removeItem('mma-test-scenario');
    try {
      const scenario = JSON.parse(rawTest) as ScenarioTemplate;
      if (scenario?.text) {
        pushDialog(buildScenarioDialog(scenario, gameState, manager?.name ?? 'Boss'));
      }
    } catch {
      // ignore invalid test payload
    }
  }, [gameState, manager, pushDialog]);

  if (!gameState) return null;

  const screen = gameState.activeScreen;

  return (
    <div style={{ width: '100vw', height: '100dvh', position: 'relative', overflow: 'hidden' }}>
      {/* Hub always renders underneath */}
      <HubScreen />

      {/* Overlay panels */}
      {screen === 'roster' && <RosterPanel />}
      {screen === 'finance' && <FinancePanel />}
      {screen === 'scout' && <ScoutPanel />}
      {screen === 'contract' && <ContractPanel />}
      {(screen === 'prefight' || screen === 'fight') && <FightScreen />}

      {/* Dialog always on top */}
      <DialogBox onOpenBuilder={onOpenBuilder} onReturnTitle={onReturnTitle} />
    </div>
  );
}
