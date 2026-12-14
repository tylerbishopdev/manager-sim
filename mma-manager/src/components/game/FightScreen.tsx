import { useState, useEffect, useRef, Component } from 'react';
import type { ReactNode, ErrorInfo } from 'react';
import { useGameStore } from '../../store/gameStore';
import { simulateFight } from '../../services/fightSim';
import type {
  FightOutcome,
  FightRoundEvent,
  ScheduledFight,
  Fighter,
} from '../../types/gameplay';
import FighterAvatar from './FighterAvatar';

// ── Error Boundary ───────────────────────────────────────
class FightErrorBoundary extends Component<
  { children: ReactNode; onBack: () => void },
  { error: Error | null; errorInfo: ErrorInfo | null }
> {
  state: { error: Error | null; errorInfo: ErrorInfo | null } = {
    error: null,
    errorInfo: null,
  };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({ errorInfo });
    console.error('[FightErrorBoundary] Caught render error:', error);
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            ...fullScreen,
            flexDirection: 'column',
            gap: 12,
            padding: 24,
            overflow: 'auto',
          }}
        >
          <div style={{ fontSize: 12, color: '#ef4444' }}>FIGHT SCREEN ERROR</div>
          <div style={{ fontSize: 8, color: '#f97316', wordBreak: 'break-all' }}>
            {this.state.error.message}
          </div>
          <button className="btn-outline" onClick={this.props.onBack}>
            BACK TO OFFICE
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function FightScreen() {
  const { gameState, setScreen } = useGameStore();
  if (!gameState) return null;

  // Fixed soft-lock: match any bout on or before today
  const todaysFight = gameState.schedule.find((f) => f.day <= gameState.day);
  if (!todaysFight) {
    return (
      <div className="scanlines" style={{ ...fullScreen, flexDirection: 'column', gap: 16 }}>
        <div style={{ fontSize: 10, color: '#888' }}>No fight scheduled today.</div>
        <button className="btn-outline" onClick={() => setScreen('overworld')}>
          BACK TO OFFICE
        </button>
      </div>
    );
  }

  const fighter = gameState.fighters.find((f) => f.id === todaysFight.fighterId);
  if (!fighter) return null;

  return (
    <FightErrorBoundary onBack={() => setScreen('overworld')}>
      <FightSimulation fight={todaysFight} fighter={fighter} />
    </FightErrorBoundary>
  );
}

function FightSimulation({ fight, fighter }: { fight: ScheduledFight; fighter: Fighter }) {
  const { gameState, manager, setScreen, recordFight } = useGameStore();

  const [phase, setPhase] = useState<'intro' | 'fighting' | 'result'>('intro');
  const [outcome, setOutcome] = useState<FightOutcome | null>(null);
  const [currentRound, setCurrentRound] = useState(0);
  const [visibleEvents, setVisibleEvents] = useState<FightRoundEvent[]>([]);
  const [f1Hp, setF1Hp] = useState(100);
  const [f2Hp, setF2Hp] = useState(100);
  const [fastMode, setFastMode] = useState(false);
  const [lastAction, setLastAction] = useState<{
    attacker: 'player' | 'opponent';
    type: FightRoundEvent['type'];
    seq: number;
  } | null>(null);
  const [roundScores, setRoundScores] = useState<{ r: number; f1: number; f2: number }[]>([]);

  const logRef = useRef<HTMLDivElement>(null);
  const speedRef = useRef(800);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const fightActiveRef = useRef(false);

  useEffect(() => {
    speedRef.current = fastMode ? 320 : 780;
  }, [fastMode]);

  const clearAllTimers = () => {
    for (const id of timersRef.current) {
      clearInterval(id);
      clearTimeout(id);
    }
    timersRef.current.clear();
  };

  const trackTimeout = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  };

  const startFight = () => {
    if (fightActiveRef.current) return;
    fightActiveRef.current = true;
    clearAllTimers();

    try {
      const result = simulateFight(fight, fighter, {
        hasCutman: gameState?.gym.staff.cutman,
        charisma: manager?.charisma,
        activeSponsors: gameState?.sponsors,
      });
      setOutcome(result);
      setPhase('fighting');
      setCurrentRound(1);
      setVisibleEvents([]);
      setRoundScores([]);
      setLastAction(null);

      playRound(result, 0);
    } catch (err) {
      console.error('[FightScreen] startFight error:', err);
      fightActiveRef.current = false;
    }
  };

  const playRound = (result: FightOutcome, roundIdx: number) => {
    if (!fightActiveRef.current) return;

    if (roundIdx >= result.rounds.length) {
      trackTimeout(() => setPhase('result'), fastMode ? 500 : 1200);
      return;
    }

    const round = result.rounds[roundIdx];
    setCurrentRound(round.number);
    setVisibleEvents((prev) => [
      ...prev,
      { text: `═══ ROUND ${round.number} ═══`, type: 'info', fighter: 'player' },
    ]);

    const prevHp1 = roundIdx > 0 ? result.rounds[roundIdx - 1].f1HpEnd : 100;
    const prevHp2 = roundIdx > 0 ? result.rounds[roundIdx - 1].f2HpEnd : 100;

    const stepEvent = (idx: number) => {
      if (!fightActiveRef.current) return;

      if (idx >= round.events.length) {
        setF1Hp(round.f1HpEnd);
        setF2Hp(round.f2HpEnd);
        setRoundScores((prev) => [
          ...prev,
          { r: round.number, f1: round.f1Score, f2: round.f2Score },
        ]);
        trackTimeout(() => playRound(result, roundIdx + 1), Math.max(400, speedRef.current));
        return;
      }

      const evt = round.events[idx];
      if (evt) {
        setVisibleEvents((prev) => [...prev, evt]);
        if (evt.type !== 'info') {
          setLastAction({
            attacker: evt.fighter,
            type: evt.type,
            seq: roundIdx * 100 + idx,
          });
        }
      }

      const progress = (idx + 1) / Math.max(1, round.events.length);
      setF1Hp(prevHp1 + (round.f1HpEnd - prevHp1) * progress);
      setF2Hp(prevHp2 + (round.f2HpEnd - prevHp2) * progress);

      trackTimeout(() => stepEvent(idx + 1), speedRef.current);
    };

    trackTimeout(() => stepEvent(0), Math.min(500, speedRef.current));
  };

  const handleSkipToResult = () => {
    if (!outcome) return;
    fightActiveRef.current = false;
    clearAllTimers();
    const lastR = outcome.rounds[outcome.rounds.length - 1];
    if (lastR) {
      setF1Hp(lastR.f1HpEnd);
      setF2Hp(lastR.f2HpEnd);
      setCurrentRound(lastR.number);
    }
    const allEvts: FightRoundEvent[] = [];
    const scores: { r: number; f1: number; f2: number }[] = [];
    for (const r of outcome.rounds) {
      allEvts.push({ text: `═══ ROUND ${r.number} ═══`, type: 'info', fighter: 'player' });
      allEvts.push(...r.events);
      scores.push({ r: r.number, f1: r.f1Score, f2: r.f2Score });
    }
    setVisibleEvents(allEvts);
    setRoundScores(scores);
    setPhase('result');
  };

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [visibleEvents]);

  useEffect(
    () => () => {
      fightActiveRef.current = false;
      clearAllTimers();
    },
    [],
  );

  const handleFinish = () => {
    if (!outcome) return;
    fightActiveRef.current = false;
    clearAllTimers();
    recordFight(outcome);
    setScreen('overworld');
  };

  // ── Intro Screen ──
  if (phase === 'intro') {
    return (
      <div
        className="scanlines"
        style={{
          ...fullScreen,
          flexDirection: 'column',
          gap: 18,
          padding: 20,
        }}
      >
        <div style={{ fontSize: 10, color: '#a3a8c3', letterSpacing: 3, textAlign: 'center' }}>
          {fight.venue.toUpperCase()}
          {fight.isMainEvent && <span style={{ color: '#f0d060' }}> ★ MAIN EVENT</span>}
        </div>

        <div className="fight-intro-matchup">
          {/* Player Fighter */}
          <div className="fight-intro-corner">
            <FighterAvatar fighter={fighter} size={104} cornerColor="#d4a017" facing="right" />
            <div style={{ fontSize: 10, color: '#f0d060', marginTop: 10 }}>
              {fighter.name.split('"')[0].trim()}
            </div>
            <div style={{ fontSize: 7, color: '#9ca3af', marginTop: 4 }}>
              "{fighter.nickname}"
            </div>
            <div style={{ fontSize: 8, color: '#e5e7eb', marginTop: 6 }}>
              {fighter.wins}W-{fighter.losses}L • {fighter.weightClass.toUpperCase()}
            </div>
            <div style={{ fontSize: 7, color: '#d4a017', marginTop: 4 }}>
              STR {fighter.stats.striking} · GRP {fighter.stats.grappling} · CRD {fighter.stats.conditioning}
            </div>
          </div>

          <div className="fight-intro-vs">VS</div>

          {/* Opponent */}
          <div className="fight-intro-corner">
            <FighterAvatar
              fighter={fight.opponent}
              size={104}
              cornerColor="#e74c3c"
              facing="left"
            />
            <div style={{ fontSize: 10, color: '#f87171', marginTop: 10 }}>
              {fight.opponent.name.split('"')[0].trim()}
            </div>
            <div style={{ fontSize: 7, color: '#9ca3af', marginTop: 4 }}>
              "{fight.opponent.nickname}"
            </div>
            <div style={{ fontSize: 8, color: '#e5e7eb', marginTop: 6 }}>
              {fight.opponent.wins}W-{fight.opponent.losses}L •{' '}
              {fight.opponent.weightClass.toUpperCase()}
            </div>
            <div style={{ fontSize: 7, color: '#f87171', marginTop: 4 }}>
              STR {fight.opponent.stats.striking} · GRP {fight.opponent.stats.grappling} · CRD{' '}
              {fight.opponent.stats.conditioning}
            </div>
          </div>
        </div>

        <div style={{ fontSize: 8, color: '#4ade80', textAlign: 'center', lineHeight: 1.8 }}>
          Base Purse: ${fight.basePurse.toLocaleString()} • Gate Split: {fight.ticketRevenueSplit}%
          {fight.ppvPoints > 0 && ` • +${fight.ppvPoints}% PPV`}
        </div>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button className="btn-gold" onClick={startFight}>
            TOUCH GLOVES — FIGHT! ▶
          </button>
          <button className="btn-outline" onClick={() => setScreen('overworld')}>
            BACK
          </button>
        </div>
      </div>
    );
  }

  const playerWon = outcome ? outcome.winnerId === fighter.id : false;
  const playerAttacking = lastAction?.attacker === 'player';
  const opponentAttacking = lastAction?.attacker === 'opponent';
  const isImpact =
    lastAction?.type === 'strike' ||
    lastAction?.type === 'grapple' ||
    lastAction?.type === 'knockout' ||
    lastAction?.type === 'submission';

  // ── Fighting / Result Screen ──
  return (
    <div
      className="scanlines"
      style={{
        ...fullScreen,
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 0,
      }}
    >
      {/* Top: Fighters + HP + Speed Controls */}
      <div className="fight-hud-bar">
        {/* Player fighter */}
        <div className="fight-hud-side">
          <FighterAvatar fighter={fighter} size={52} cornerColor="#d4a017" facing="right" />
          <div>
            <div style={{ fontSize: 9, color: '#f0d060' }}>
              {fighter.name.split('"')[0].trim()}
            </div>
            <HpBar hp={f1Hp} color="#d4a017" />
          </div>
        </div>

        {/* Center round + scoreboard + speed */}
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 7, color: '#9ca3af', letterSpacing: 2 }}>ROUND</div>
          <div style={{ fontSize: 18, color: '#f0d060', margin: '2px 0' }}>{currentRound}</div>
          {roundScores.length > 0 && (
            <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 2 }}>
              {roundScores.map((rs) => (
                <span
                  key={rs.r}
                  style={{
                    fontSize: 6,
                    padding: '2px 5px',
                    background: '#16182c',
                    border: '1px solid #333',
                    color: rs.f1 >= rs.f2 ? '#4ade80' : '#f87171',
                  }}
                >
                  R{rs.r}: {rs.f1}-{rs.f2}
                </span>
              ))}
            </div>
          )}
          {phase === 'fighting' && (
            <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 6 }}>
              <button
                type="button"
                className="fight-speed-btn"
                onClick={() => setFastMode((v) => !v)}
              >
                {fastMode ? '2x FAST' : '1x SPEED'}
              </button>
              <button
                type="button"
                className="fight-speed-btn"
                onClick={handleSkipToResult}
              >
                SKIP ▶▶
              </button>
            </div>
          )}
        </div>

        {/* Opponent */}
        <div className="fight-hud-side fight-hud-side--right">
          <FighterAvatar
            fighter={fight.opponent}
            size={52}
            cornerColor="#e74c3c"
            facing="left"
          />
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 9, color: '#f87171' }}>
              {fight.opponent.name.split('"')[0].trim()}
            </div>
            <HpBar hp={f2Hp} color="#e74c3c" />
          </div>
        </div>
      </div>

      {/* Middle: Octagon Arena Face-Off OR Result Card */}
      <div className="fight-arena-stage">
        {phase === 'result' && outcome ? (
          <div className="fight-result-card animate-slideUp">
            <div
              style={{
                fontSize: 20,
                color: playerWon ? '#4ade80' : '#ef4444',
                textShadow: '0 0 20px currentColor',
                marginBottom: 10,
              }}
            >
              {playerWon ? 'VICTORY!' : 'DEFEAT'}
            </div>
            <div style={{ fontSize: 9, color: '#e5e7eb', marginBottom: 12 }}>
              {outcome.result.toUpperCase()} — Round {outcome.finalRound}
            </div>

            <div className="fight-earnings-grid">
              <span>Base Purse</span>
              <span style={{ color: '#4ade80' }}>+${outcome.earnings.basePurse.toLocaleString()}</span>
              {outcome.earnings.winBonus > 0 && (
                <>
                  <span>Win Bonus</span>
                  <span style={{ color: '#4ade80' }}>
                    +${outcome.earnings.winBonus.toLocaleString()}
                  </span>
                </>
              )}
              {outcome.earnings.ticketRevenue > 0 && (
                <>
                  <span>Gate Share</span>
                  <span style={{ color: '#4ade80' }}>
                    +${outcome.earnings.ticketRevenue.toLocaleString()}
                  </span>
                </>
              )}
              {outcome.earnings.ppvRevenue > 0 && (
                <>
                  <span>PPV Cut</span>
                  <span style={{ color: '#4ade80' }}>
                    +${outcome.earnings.ppvRevenue.toLocaleString()}
                  </span>
                </>
              )}
              {outcome.earnings.sponsorBonuses > 0 && (
                <>
                  <span>Sponsor Bonus</span>
                  <span style={{ color: '#f0d060' }}>
                    +${outcome.earnings.sponsorBonuses.toLocaleString()}
                  </span>
                </>
              )}
              <span>Medical</span>
              <span style={{ color: '#f87171' }}>
                -${outcome.earnings.medicalCosts.toLocaleString()}
              </span>
              <span style={{ borderTop: '1px solid #333', paddingTop: 6, color: '#f0d060' }}>
                NET PAYOUT
              </span>
              <span
                style={{
                  borderTop: '1px solid #333',
                  paddingTop: 6,
                  color: outcome.earnings.total >= 0 ? '#4ade80' : '#ef4444',
                }}
              >
                {outcome.earnings.total >= 0 ? '+' : '-'}$
                {Math.abs(outcome.earnings.total).toLocaleString()}
              </span>
            </div>

            {outcome.injuryToPlayer !== 'none' && (
              <div style={{ fontSize: 8, color: '#f87171', marginBottom: 12 }}>
                🩹 Post-fight Injury: {outcome.injuryToPlayer.toUpperCase()}
              </div>
            )}

            <button className="btn-gold" onClick={handleFinish}>
              COLLECT PAYCHECK ▶
            </button>
          </div>
        ) : (
          <div className="fight-octagon-ring">
            <div className="fight-ring-venue">{fight.venue.toUpperCase()}</div>
            <div className="fight-clash-row">
              <div
                key={`p-${lastAction?.seq ?? 0}`}
                className={`fight-sprite-wrap${
                  playerAttacking && isImpact ? ' fight-sprite--lunge-right' : ''
                }${opponentAttacking && isImpact ? ' fight-sprite--hit' : ''}`}
              >
                <FighterAvatar
                  fighter={fighter}
                  size={112}
                  cornerColor="#d4a017"
                  facing="right"
                  hitFlash={opponentAttacking && isImpact}
                />
              </div>

              <div className="fight-clash-badge">
                {lastAction?.type === 'knockout'
                  ? 'KO!'
                  : lastAction?.type === 'submission'
                    ? 'TAP!'
                    : lastAction?.type === 'grapple'
                      ? 'CLINCH'
                      : 'VS'}
              </div>

              <div
                key={`o-${lastAction?.seq ?? 0}`}
                className={`fight-sprite-wrap${
                  opponentAttacking && isImpact ? ' fight-sprite--lunge-left' : ''
                }${playerAttacking && isImpact ? ' fight-sprite--hit' : ''}`}
              >
                <FighterAvatar
                  fighter={fight.opponent}
                  size={112}
                  cornerColor="#e74c3c"
                  facing="left"
                  hitFlash={playerAttacking && isImpact}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom: Commentary log (lower third) */}
      <div
        ref={logRef}
        style={{
          height: '28vh',
          background: 'rgba(6, 6, 16, 0.92)',
          borderTop: '2px solid #2b2d42',
          padding: '12px 20px',
          overflow: 'auto',
          fontFamily: '"Press Start 2P", monospace',
        }}
      >
        {visibleEvents.filter(Boolean).map((evt, i, arr) => (
          <div
            key={i}
            style={{
              fontSize: 8,
              color: eventColor(evt),
              marginBottom: 5,
              lineHeight: 1.7,
              opacity: i === arr.length - 1 ? 1 : 0.72,
            }}
          >
            {evt.text}
          </div>
        ))}
      </div>
    </div>
  );
}

function HpBar({ hp, color }: { hp: number; color: string }) {
  return (
    <div style={{ width: 'clamp(90px, 18vw, 150px)', height: 12, background: '#111', border: '1px solid #333', marginTop: 4 }}>
      <div
        style={{
          width: `${Math.max(0, hp)}%`,
          height: '100%',
          background: hp > 50 ? color : hp > 25 ? '#f97316' : '#ef4444',
          transition: 'width 0.25s',
        }}
      />
    </div>
  );
}

function eventColor(evt: FightRoundEvent): string {
  if (!evt?.type) return '#888';
  switch (evt.type) {
    case 'knockout':
      return '#ef4444';
    case 'submission':
      return '#c084fc';
    case 'strike':
      return evt.fighter === 'player' ? '#4ade80' : '#fb923c';
    case 'grapple':
      return evt.fighter === 'player' ? '#60a5fa' : '#fb923c';
    case 'taunt':
      return '#f0d060';
    case 'info':
      return '#d4a017';
    default:
      return '#888';
  }
}

const fullScreen: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: '#0a0a1a',
  zIndex: 40,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontFamily: '"Press Start 2P", monospace',
};
