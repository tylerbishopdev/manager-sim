import { useState, useEffect } from 'react';
import type { Screen, ManagerCharacter } from './types';
import { useGameStore, hasSavedGame, getSavedGameSummary } from './store/gameStore';
import { useAdminStore } from './store/adminStore';
import TitleScreen from './components/TitleScreen';
import CharacterSelect from './components/CharacterSelect';
import CharacterCreator from './components/CharacterCreator';
import ConfirmScreen from './components/ConfirmScreen';
import GameScreen from './components/game/GameScreen';
import AdminPanel from './components/admin/AdminPanel';

export default function App() {
  const [screen, setScreen] = useState<Screen>('title');
  const [selectedManager, setSelectedManager] = useState<ManagerCharacter | null>(null);
  const { gameStarted, startGame, loadSavedGame, returnToTitle } = useGameStore();

  // Sync admin / game builder content on startup so live bundles work for players
  useEffect(() => {
    useAdminStore.getState().initFromApi();
  }, []);

  const handleOpenBuilderFromGame = () => {
    returnToTitle();
    setScreen('admin');
  };

  const handleReturnTitleFromGame = () => {
    returnToTitle();
    setScreen('title');
  };

  // If game is running, render the gameplay
  if (gameStarted) {
    return (
      <GameScreen
        onOpenBuilder={handleOpenBuilderFromGame}
        onReturnTitle={handleReturnTitleFromGame}
      />
    );
  }

  const handleSelectPreset = (char: ManagerCharacter) => {
    setSelectedManager(char);
    setScreen('confirm');
  };

  const handleCustomConfirm = (char: ManagerCharacter) => {
    setSelectedManager(char);
    setScreen('confirm');
  };

  const handleBegin = () => {
    if (selectedManager) {
      startGame(selectedManager);
    }
  };

  const handleContinue = () => {
    loadSavedGame();
  };

  const saveSummary = getSavedGameSummary();

  switch (screen) {
    case 'title':
      return (
        <TitleScreen
          onStart={() => setScreen('select')}
          onContinue={handleContinue}
          hasSave={hasSavedGame()}
          saveSummary={saveSummary}
          onAdmin={() => setScreen('admin')}
        />
      );
    case 'select':
      return (
        <CharacterSelect
          onSelect={handleSelectPreset}
          onCustom={() => setScreen('create')}
          onBack={() => setScreen('title')}
        />
      );
    case 'create':
      return (
        <CharacterCreator
          onConfirm={handleCustomConfirm}
          onBack={() => setScreen('select')}
        />
      );
    case 'confirm':
      return selectedManager ? (
        <ConfirmScreen
          manager={selectedManager}
          onConfirm={handleBegin}
          onBack={() => setScreen(selectedManager.preset ? 'select' : 'create')}
        />
      ) : null;
    case 'admin':
      return <AdminPanel onBack={() => setScreen('title')} />;
    default:
      return null;
  }
}
