import { useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { getGameSettings } from '../../services/contentResolver';
import StatBar from '../StatBar';
import FighterAvatar from './FighterAvatar';

export default function RosterPanel() {
  const {
    gameState,
    setScreen,
    restFighter,
    extendContract,
    removeFighter,
    pushDialog,
  } = useGameStore();
  const [confirmReleaseId, setConfirmReleaseId] = useState<string | null>(null);

  if (!gameState) return null;

  const trainCost = getGameSettings().trainingCost;

  const openQuickTrain = (fighterId: string) => {
    const f = gameState.fighters.find((x) => x.id === fighterId);
    if (!f) return;
    setScreen('overworld');
    pushDialog({
      speaker: 'TRAINER',
      text: `${f.name} (${f.health}% HP, ${f.morale}% Morale)\nAP: ${gameState.actionPoints}/${gameState.maxActionPoints} • Session: $${trainCost} & 1 AP`,
      choices: [
        { label: `Striking (${f.stats.striking}/10)`, action: `train:${f.id}:striking` },
        { label: `Grappling (${f.stats.grappling}/10)`, action: `train:${f.id}:grappling` },
        { label: `Conditioning (${f.stats.conditioning}/10)`, action: `train:${f.id}:conditioning` },
        { label: 'Ice Bath & Rest ($100 • +22 HP)', action: `rest:${f.id}` },
        { label: 'Back', action: 'dismiss' },
      ],
    });
  };

  const handleRest = (fighterId: string) => {
    const res = restFighter(fighterId);
    pushDialog({ speaker: 'TRAINER', text: res.message });
  };

  const handleExtend = (fighterId: string) => {
    const res = extendContract(fighterId, 6);
    pushDialog({ speaker: 'CONTRACTS', text: res.message });
  };

  const handleRelease = (fighterId: string, name: string) => {
    removeFighter(fighterId);
    setConfirmReleaseId(null);
    pushDialog({ speaker: 'FRONT DESK', text: `${name} has been released from the gym.` });
  };

  return (
    <div className="scanlines game-panel">
      <div className="game-panel-header">
        <div>
          <h2 className="game-panel-title">
            ROSTER ({gameState.fighters.length}/{gameState.gym.maxFighters})
          </h2>
          <div className="game-panel-sub">
            ⚡ AP: {gameState.actionPoints}/{gameState.maxActionPoints} • Bank: $
            {gameState.money.toLocaleString()}
          </div>
        </div>
        <button className="btn-outline" onClick={() => setScreen('overworld')}>
          ◀ BACK
        </button>
      </div>

      <div className="game-panel-divider" />

      {gameState.fighters.length === 0 ? (
        <div style={{ textAlign: 'center', marginTop: 48 }}>
          <div style={{ fontSize: 9, color: '#9ca3af', marginBottom: 16 }}>
            No fighters signed yet. Go scout fresh talent!
          </div>
          <button className="btn-gold" onClick={() => setScreen('scout')}>
            OPEN SCOUT ▶
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {gameState.fighters.map((f) => {
            const isBooked = gameState.schedule.some((s) => s.fighterId === f.id);
            return (
              <div key={f.id} className="game-card roster-card">
                <div className="roster-card-left">
                  <FighterAvatar
                    fighter={f}
                    size={80}
                    cornerColor={f.titleHolder ? '#facc15' : '#d4a017'}
                  />
                  {f.titleHolder && <span className="roster-badge roster-badge--champ">★ CHAMP</span>}
                  {!f.titleHolder && f.ranking && (
                    <span className="roster-badge roster-badge--rank">#{f.ranking} RANK</span>
                  )}
                  {isBooked && <span className="roster-badge roster-badge--booked">BOOKED</span>}
                </div>

                <div className="roster-card-body">
                  <div className="roster-card-name">{f.name}</div>
                  <div className="roster-card-meta">
                    {f.weightClass.toUpperCase()} • {f.wins}W-{f.losses}L ({f.knockouts} KO) •{' '}
                    {f.personality.toUpperCase()} • FAME {f.fame}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 420 }}>
                    <StatBar label="STRIKING" value={f.stats.striking} />
                    <StatBar label="GRAPPLING" value={f.stats.grappling} />
                    <StatBar label="CARDIO" value={f.stats.conditioning} />
                    <StatBar label="DURABILITY" value={f.stats.durability} />
                  </div>

                  <div className="roster-stats-row">
                    <span style={{ color: f.health > 50 ? '#4ade80' : '#ef4444' }}>
                      HP: {f.health}%
                    </span>
                    <span style={{ color: f.morale > 50 ? '#60a5fa' : '#f97316' }}>
                      MORALE: {f.morale}%
                    </span>
                    <span style={{ color: '#cbd5e1' }}>${f.salary}/wk</span>
                    <span style={{ color: f.contractWeeksLeft <= 2 ? '#f97316' : '#cbd5e1' }}>
                      {f.contractWeeksLeft}wk left
                    </span>
                    {f.injury !== 'none' && (
                      <span style={{ color: '#ef4444' }}>
                        🩹 {f.injury.toUpperCase()} ({f.injuryDaysLeft}d)
                      </span>
                    )}
                  </div>

                  {/* Quick Actions */}
                  <div className="roster-actions-row">
                    <button
                      type="button"
                      className="btn-outline roster-action-btn"
                      onClick={() => openQuickTrain(f.id)}
                    >
                      TRAIN (1 AP)
                    </button>
                    <button
                      type="button"
                      className="btn-outline roster-action-btn"
                      onClick={() => handleRest(f.id)}
                    >
                      REST ($100 • 1 AP)
                    </button>
                    <button
                      type="button"
                      className="btn-outline roster-action-btn"
                      onClick={() => handleExtend(f.id)}
                    >
                      EXTEND +6WK
                    </button>
                    {confirmReleaseId === f.id ? (
                      <button
                        type="button"
                        className="btn-outline roster-action-btn roster-action-btn--danger"
                        onClick={() => handleRelease(f.id, f.name)}
                      >
                        CONFIRM CUT
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-outline roster-action-btn"
                        onClick={() => setConfirmReleaseId(f.id)}
                      >
                        RELEASE
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
