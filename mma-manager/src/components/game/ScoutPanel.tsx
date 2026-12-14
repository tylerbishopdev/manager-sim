import { useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { generateFighter } from '../../services/fighterGen';
import StatBar from '../StatBar';
import FighterAvatar from './FighterAvatar';
import type { Fighter } from '../../types/gameplay';

export default function ScoutPanel() {
  const { gameState, manager, setScreen, addFighter, spendMoney, pushDialog } = useGameStore();
  if (!gameState || !manager) return null;

  const hasStaffScout = gameState.gym.staff.scout;

  // Generate pool based on manager scouting, connections, and hired Scout staff
  const [pool] = useState<Fighter[]>(() => {
    const tiers =
      hasStaffScout || manager.scouting >= 7
        ? (['local', 'regional', 'national'] as const)
        : manager.scouting >= 4
          ? (['scrub', 'local', 'regional'] as const)
          : (['scrub', 'local'] as const);
    const count = 4 + Math.floor(manager.connections / 3) + (hasStaffScout ? 2 : 0);
    return Array.from({ length: count }, () =>
      generateFighter({ tier: tiers[Math.floor(Math.random() * tiers.length)] }),
    );
  });

  const [selectedId, setSelectedId] = useState<string | null>(pool[0]?.id ?? null);
  const [scouted, setScouted] = useState<Set<string>>(new Set());

  const selected = pool.find((f) => f.id === selectedId);
  const rawScoutCost = Math.max(0, 200 - manager.scouting * 20);
  const scoutCost = hasStaffScout ? Math.floor(rawScoutCost * 0.5) : rawScoutCost;

  // Negotiation discount on signing bonus (up to 25% off)
  const negotiationMult = Math.max(0.75, 1 - Math.max(0, manager.negotiation - 5) * 0.05);
  const getSigningBonus = (f: Fighter) => Math.round(f.salary * 2 * negotiationMult);

  const handleScout = (f: Fighter) => {
    if (scouted.has(f.id)) return;
    if (scoutCost > 0 && !spendMoney(scoutCost)) {
      pushDialog({ speaker: 'SCOUT', text: `Need $${scoutCost} to run a background report.` });
      return;
    }
    setScouted(new Set(scouted).add(f.id));
  };

  const handleSign = (f: Fighter) => {
    if (gameState.fighters.length >= gameState.gym.maxFighters) {
      pushDialog({
        speaker: 'SYSTEM',
        text: `Roster is full (${gameState.fighters.length}/${gameState.gym.maxFighters})! Upgrade your gym in GYM for more slots.`,
      });
      return;
    }
    const signingBonus = getSigningBonus(f);
    if (!spendMoney(signingBonus)) {
      pushDialog({
        speaker: 'SCOUT',
        text: `Need $${signingBonus.toLocaleString()} signing bonus. Book a fight or hit VISIT for cash!`,
      });
      return;
    }
    const signed: Fighter = {
      ...f,
      contractWeeksLeft: 8 + Math.floor(manager.negotiation * 1.5),
      signedDay: gameState.day,
    };
    addFighter(signed);
    pushDialog({
      speaker: 'SCOUT',
      text: `${f.name} SIGNED for ${signed.contractWeeksLeft} weeks! Welcome to the camp!`,
    });
    setScreen('overworld');
  };

  return (
    <div className="scanlines game-panel scout-layout">
      {/* Left: Fighter list */}
      <div className="scout-sidebar">
        <div className="game-panel-header" style={{ marginBottom: 10 }}>
          <h2 className="game-panel-title" style={{ fontSize: 12 }}>
            SCOUT
          </h2>
          <button className="btn-outline" onClick={() => setScreen('overworld')}>
            ✕
          </button>
        </div>
        <div style={{ fontSize: 7, color: '#9ca3af', marginBottom: 12, lineHeight: 1.7 }}>
          Scout Report: ${scoutCost} {hasStaffScout ? '(50% Staff Disc.)' : ''}
          <br />
          Roster: {gameState.fighters.length}/{gameState.gym.maxFighters} • Bank: $
          {gameState.money.toLocaleString()}
        </div>

        <div className="scout-list">
          {pool.map((f) => (
            <div
              key={f.id}
              onClick={() => setSelectedId(f.id)}
              className={`scout-list-item${selectedId === f.id ? ' scout-list-item--active' : ''}`}
            >
              <FighterAvatar fighter={f} size={44} cornerColor={selectedId === f.id ? '#f0d060' : '#4b5563'} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 8, color: '#f0d060', marginBottom: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {f.name}
                </div>
                <div style={{ fontSize: 7, color: '#9ca3af' }}>
                  {f.weightClass.toUpperCase()} • {f.wins}W-{f.losses}L • ${f.salary}/wk
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right: Selected fighter details */}
      <div className="scout-detail">
        {selected ? (
          <>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 18, flexWrap: 'wrap' }}>
              <FighterAvatar fighter={selected} size={84} cornerColor="#d4a017" />
              <div>
                <div style={{ fontSize: 12, color: '#f0d060', marginBottom: 6, letterSpacing: 1 }}>
                  {selected.name}
                </div>
                <div style={{ fontSize: 8, color: '#9ca3af', lineHeight: 1.7 }}>
                  "{selected.nickname}" • {selected.weightClass.toUpperCase()}
                  <br />
                  {selected.personality.toUpperCase()} • {selected.wins}W-{selected.losses}L • Fame{' '}
                  {selected.fame}
                </div>
              </div>
            </div>

            {/* Stats */}
            <div style={{ marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 5, maxWidth: 420 }}>
              <StatBar label="STRIKING" value={selected.stats.striking} />
              <StatBar label="GRAPPLING" value={selected.stats.grappling} />
              <StatBar label="CARDIO" value={selected.stats.conditioning} />
              <StatBar label="DURABILITY" value={selected.stats.durability} />
            </div>

            {/* Potential (if scouted) */}
            {scouted.has(selected.id) ? (
              <div style={{ marginBottom: 18, maxWidth: 420 }}>
                <div style={{ fontSize: 8, color: '#f0d060', marginBottom: 8, letterSpacing: 2 }}>
                  ★ HIDDEN POTENTIAL (SCOUTED)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <StatBar label="STR POT" value={selected.potential.striking} />
                  <StatBar label="GRP POT" value={selected.potential.grappling} />
                  <StatBar label="CRD POT" value={selected.potential.conditioning} />
                  <StatBar label="DUR POT" value={selected.potential.durability} />
                </div>
              </div>
            ) : (
              <button
                className="btn-outline"
                onClick={() => handleScout(selected)}
                style={{ marginBottom: 18 }}
              >
                REVEAL POTENTIAL (${scoutCost})
              </button>
            )}

            {/* Contract info */}
            <div className="game-card" style={{ maxWidth: 420, marginBottom: 18, fontSize: 8, color: '#cbd5e1', lineHeight: 2 }}>
              <div>Asking salary: ${selected.salary.toLocaleString()}/wk</div>
              <div>
                Signing bonus: ${getSigningBonus(selected).toLocaleString()}
                {negotiationMult < 1 && (
                  <span style={{ color: '#4ade80' }}> (Negotiation discount!)</span>
                )}
              </div>
              <div>
                Contract length: {8 + Math.floor(manager.negotiation * 1.5)} weeks • {selected.fightBonus}% purse share
              </div>
            </div>

            <button className="btn-gold" onClick={() => handleSign(selected)}>
              SIGN FIGHTER (${getSigningBonus(selected).toLocaleString()})
            </button>
          </>
        ) : (
          <div style={{ fontSize: 9, color: '#6b7280', textAlign: 'center', marginTop: 60 }}>
            Select a prospect to view details
          </div>
        )}
      </div>
    </div>
  );
}
