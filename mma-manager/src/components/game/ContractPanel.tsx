import { useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { generateOpponent } from '../../services/fighterGen';
import { getVenuePool } from '../../services/contentResolver';
import type { ScheduledFight } from '../../types/gameplay';
import FighterAvatar from './FighterAvatar';

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
function rng(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export default function ContractPanel() {
  const { gameState, manager, setScreen, addFight, pushDialog } = useGameStore();
  if (!gameState || !manager) return null;

  const availableFighters = gameState.fighters.filter(
    (f) => f.injury === 'none' && !gameState.schedule.some((s) => s.fighterId === f.id),
  );

  // Negotiation perk boosts purse & ticket split
  const negBonusMult = 1 + Math.max(0, manager.negotiation - 5) * 0.04;
  const negGateBonus = Math.max(0, manager.negotiation - 5) * 2;

  const [offers] = useState(() => {
    const venuePool = getVenuePool();
    const eligible = venuePool.filter(
      (v) => (v.minReputation ?? 0) <= (gameState?.gym.reputation ?? 0),
    );
    const vPool = eligible.length > 0 ? eligible : venuePool;

    const count = 3 + Math.floor(manager.connections / 3);
    return Array.from({ length: count }, (_, i) => {
      const venueTemplate = pick(vPool);
      const prestige = Math.min(
        10,
        Math.max(1, venueTemplate.prestige ?? rng(1, 3 + Math.floor(manager.connections / 2))),
      );
      const isMain =
        (venueTemplate.ppvAvailable && prestige >= 7 && Math.random() < 0.35) ||
        (prestige >= 7 && Math.random() < 0.3);
      const rawPurse = venueTemplate.basePurse ?? prestige * 500 + rng(500, 2000);
      const basePurse = Math.round(rawPurse * negBonusMult);
      const rawGate = venueTemplate.ticketRevenueSplit ?? rng(8, 16);
      // Early game first fight is sooner (3-6 days out) so player gets into action quickly!
      const isFirstFight = gameState.fightHistory.length === 0;
      const daysOut = isFirstFight ? rng(3, 6) : rng(4, 12);

      return {
        id: `offer-${i}-${Date.now()}`,
        venue: venueTemplate.name,
        venueCity: venueTemplate.city && venueTemplate.city !== 'Unknown City' ? venueTemplate.city : '',
        prestige,
        isMainEvent: isMain,
        basePurse,
        ppvPoints: isMain ? rng(2, 8) : 0,
        ticketRevenueSplit: Math.min(45, rawGate + negGateBonus),
        daysOut,
        difficulty: isFirstFight ? rng(-1, 0) : rng(-1, 2),
      };
    });
  });

  // Auto-select fighter if there's only 1 available for frictionless onboarding
  const [selectedFighter, setSelectedFighter] = useState<string | null>(
    availableFighters.length === 1 ? availableFighters[0].id : null,
  );
  const [selectedOffer, setSelectedOffer] = useState<number | null>(0);

  const handleBook = () => {
    if (selectedOffer === null || !selectedFighter) return;
    const offer = offers[selectedOffer];
    const fighter = gameState.fighters.find((f) => f.id === selectedFighter);
    if (!fighter) return;

    const opponent = generateOpponent(fighter, offer.difficulty);
    const fight: ScheduledFight = {
      id: `fight-${Date.now()}`,
      day: gameState.day + offer.daysOut,
      fighterId: fighter.id,
      opponent,
      venue: offer.venue,
      isMainEvent: offer.isMainEvent,
      basePurse: offer.basePurse,
      ppvPoints: offer.ppvPoints,
      ticketRevenueSplit: offer.ticketRevenueSplit,
      prestige: offer.prestige,
    };

    addFight(fight);
    pushDialog({
      speaker: 'PROMOTER',
      text: `BOUT SIGNED! ${fighter.name} vs ${opponent.name} at ${offer.venue} in ${offer.daysOut} days ($${offer.basePurse.toLocaleString()} base purse).\nKeep training or hustle the city until fight night!`,
    });
    setScreen('overworld');
  };

  return (
    <div className="scanlines game-panel">
      <div className="game-panel-header">
        <div>
          <h2 className="game-panel-title">BOOK A FIGHT</h2>
          <div className="game-panel-sub">
            Gym Rep: {gameState.gym.reputation}%
            {negBonusMult > 1 ? ` • Negotiation Bonus +${Math.round((negBonusMult - 1) * 100)}% Purse` : ''}
          </div>
        </div>
        <button className="btn-outline" onClick={() => setScreen('overworld')}>
          ✕ CLOSE
        </button>
      </div>

      <div className="game-panel-divider" />

      {/* Step 1: Pick your fighter */}
      <div className="contract-section-label">1. SELECT YOUR FIGHTER</div>
      <div style={{ display: 'flex', gap: 10, marginBottom: 22, flexWrap: 'wrap' }}>
        {availableFighters.length === 0 ? (
          <div style={{ fontSize: 8, color: '#9ca3af' }}>
            No available fighters right now (injured or already booked).
          </div>
        ) : (
          availableFighters.map((f) => (
            <div
              key={f.id}
              onClick={() => setSelectedFighter(f.id)}
              className={`contract-fighter-chip${
                selectedFighter === f.id ? ' contract-fighter-chip--active' : ''
              }`}
            >
              <FighterAvatar
                fighter={f}
                size={40}
                cornerColor={selectedFighter === f.id ? '#f0d060' : '#4b5563'}
              />
              <div>
                <div style={{ fontSize: 8, color: selectedFighter === f.id ? '#f0d060' : '#e5e7eb' }}>
                  {f.name.split('"')[0].trim()}
                </div>
                <div style={{ fontSize: 7, color: '#9ca3af', marginTop: 3 }}>
                  {f.wins}W-{f.losses}L • HP {f.health}%
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Step 2: Pick an offer */}
      <div className="contract-section-label">2. SELECT FIGHT OFFER</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 22 }}>
        {offers.map((offer, i) => (
          <div
            key={offer.id}
            onClick={() => setSelectedOffer(i)}
            className={`game-card contract-offer-card${
              selectedOffer === i ? ' contract-offer-card--active' : ''
            }`}
          >
            <div>
              <div style={{ fontSize: 9, color: '#f0d060', marginBottom: 4 }}>
                {offer.venue}
                {offer.venueCity ? `, ${offer.venueCity}` : ''}{' '}
                {offer.isMainEvent && <span style={{ color: '#4ade80' }}>★ MAIN EVENT</span>}
              </div>
              <div style={{ fontSize: 7, color: '#9ca3af' }}>
                Prestige: {'★'.repeat(Math.min(5, Math.ceil(offer.prestige / 2)))} • Fight in{' '}
                <span style={{ color: '#e5e7eb' }}>{offer.daysOut} days</span> •{' '}
                {offer.difficulty <= -1
                  ? 'Favorable Matchup'
                  : offer.difficulty === 0
                    ? 'Even Matchup'
                    : 'Tough Opponent'}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 10, color: '#4ade80', marginBottom: 3 }}>
                ${offer.basePurse.toLocaleString()}
              </div>
              <div style={{ fontSize: 7, color: '#9ca3af' }}>
                {offer.ppvPoints > 0 ? `+${offer.ppvPoints}% PPV · ` : ''}
                {offer.ticketRevenueSplit}% gate
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Book button */}
      {selectedOffer !== null && selectedFighter && (
        <div>
          <button className="btn-gold" onClick={handleBook}>
            SIGN BOUT CONTRACT ▶
          </button>
        </div>
      )}
    </div>
  );
}
