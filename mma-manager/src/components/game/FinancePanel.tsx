import { useGameStore, STAFF_WEEKLY } from '../../store/gameStore';
import type { GameState } from '../../types/gameplay';

export default function FinancePanel() {
  const { gameState, setScreen } = useGameStore();
  if (!gameState) return null;

  const salaries = gameState.fighters.reduce((s, f) => s + f.salary, 0);
  const gymRent = gameState.gym.rent;
  const staffCost = (
    Object.entries(gameState.gym.staff) as [keyof GameState['gym']['staff'], boolean][]
  )
    .filter(([, hired]) => hired)
    .reduce((sum, [role]) => sum + (STAFF_WEEKLY[role] ?? 0), 0);

  const totalWeeklyExpenses = salaries + gymRent + staffCost;
  const weeklySponsorIncome = gameState.sponsors
    .filter((s) => s.requirementMet && s.weeksLeft > 0)
    .reduce((sum, s) => sum + s.weeklyPayment, 0);
  const netWeeklyCashflow = weeklySponsorIncome - totalWeeklyExpenses;

  const lastFight = gameState.fightHistory[gameState.fightHistory.length - 1];
  const daysToBills = 7 - ((gameState.day - 1) % 7);

  return (
    <div className="scanlines game-panel">
      <div className="game-panel-header">
        <div>
          <h2 className="game-panel-title">FINANCES</h2>
          <div className="game-panel-sub">
            Day {gameState.day} • Next weekly settlement in {daysToBills} day
            {daysToBills !== 1 ? 's' : ''}
          </div>
        </div>
        <button className="btn-outline" onClick={() => setScreen('overworld')}>
          ◀ BACK
        </button>
      </div>

      <div className="game-panel-divider" />

      {/* Balance */}
      <div className="game-card" style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 8, color: '#9ca3af', marginBottom: 6 }}>CURRENT BALANCE</div>
        <div
          style={{
            fontSize: 20,
            color: gameState.money >= 0 ? '#4ade80' : '#ef4444',
            textShadow: '0 0 10px currentColor',
          }}
        >
          ${gameState.money.toLocaleString()}
        </div>
      </div>

      {/* Weekly Cashflow */}
      <div className="game-card" style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 9, color: '#f0d060', marginBottom: 10, letterSpacing: 2 }}>
          WEEKLY CASHFLOW
        </div>
        <Row label="Sponsor Deals" value={weeklySponsorIncome} />
        <Row label="Fighter Salaries" value={-salaries} />
        <Row label="Gym Rent" value={-gymRent} />
        {staffCost > 0 && <Row label="Gym Staff" value={-staffCost} />}
        <div style={{ borderTop: '1px solid #2b2d42', marginTop: 8, paddingTop: 8 }}>
          <Row label="NET / WEEK" value={netWeeklyCashflow} bold />
        </div>
      </div>

      {/* Active Sponsors */}
      <div className="game-card" style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 9, color: '#f59e0b', marginBottom: 10, letterSpacing: 2 }}>
          ACTIVE SPONSORS ({gameState.sponsors.length}/3)
        </div>
        {gameState.sponsors.length === 0 ? (
          <div style={{ fontSize: 7, color: '#9ca3af', lineHeight: 1.8 }}>
            No active sponsors yet. Tap VISIT -&gt; Pitch Local Sponsors to land weekly checks!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {gameState.sponsors.map((s) => (
              <div
                key={s.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 6,
                  padding: '8px 10px',
                  background: '#0b0c1a',
                  border: '1px solid #2b2d42',
                  fontSize: 7,
                }}
              >
                <div>
                  <div style={{ color: '#f0d060', marginBottom: 3 }}>{s.name}</div>
                  <div style={{ color: '#9ca3af' }}>
                    {s.weeksLeft}wk left{s.requirement ? ` • Req: ${s.requirement.replace(/_/g, ' ')}` : ''}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ color: '#4ade80' }}>+${s.weeklyPayment}/wk</div>
                  <div style={{ color: '#f59e0b', marginTop: 2 }}>+${s.fightBonus}/fight</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Last fight earnings */}
      {lastFight && (
        <div className="game-card" style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 9, color: '#4ade80', marginBottom: 10, letterSpacing: 2 }}>
            LAST FIGHT EARNINGS
          </div>
          <Row label="Base Purse" value={lastFight.earnings.basePurse} />
          <Row label="Win Bonus" value={lastFight.earnings.winBonus} />
          <Row label="PPV Revenue" value={lastFight.earnings.ppvRevenue} />
          <Row label="Ticket Revenue" value={lastFight.earnings.ticketRevenue} />
          <Row label="Sponsor Bonuses" value={lastFight.earnings.sponsorBonuses} />
          <Row label="Medical Costs" value={-lastFight.earnings.medicalCosts} />
          <div style={{ borderTop: '1px solid #2b2d42', marginTop: 8, paddingTop: 8 }}>
            <Row label="NET PAYOUT" value={lastFight.earnings.total} bold />
          </div>
        </div>
      )}

      {/* Career stats */}
      <div className="game-card">
        <div style={{ fontSize: 9, color: '#9ca3af', marginBottom: 10, letterSpacing: 2 }}>
          CAREER
        </div>
        <Row label="Total Earned" value={gameState.totalEarnings} />
        <Row label="Total Spent" value={-gameState.totalSpent} />
        <Row label="Fights Completed" value={gameState.fightHistory.length} plain />
        <Row label="Titles Won" value={gameState.championsWon} plain />
        <Row label="Gym Level" value={gameState.gym.level} plain />
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  bold,
  plain,
}: {
  label: string;
  value: number;
  bold?: boolean;
  plain?: boolean;
}) {
  const color = plain ? '#e5e7eb' : value >= 0 ? '#4ade80' : '#ef4444';
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        fontSize: bold ? 9 : 8,
        color: bold ? color : '#cbd5e1',
        marginBottom: 5,
      }}
    >
      <span>{label}</span>
      <span style={{ color }}>
        {plain ? value : (value >= 0 ? '+' : '-') + '$' + Math.abs(value).toLocaleString()}
      </span>
    </div>
  );
}
