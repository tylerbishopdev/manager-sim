import { useState, useMemo, useEffect } from 'react';
import { useGameStore, STAFF_COSTS } from '../../store/gameStore';
import {
  getGameSettings,
  getGymLevels,
  isAdminContentActive,
} from '../../services/contentResolver';
import { getHighlightedApps } from '../../data/storyline';
import { STREET_HUSTLES } from '../../data/scenarios';
import type { PhoneAppId } from '../../types/gameplay';
import ObjectiveTracker from './ObjectiveTracker';
import {
  PhoneCallScreen,
  PhoneCallDialogueModal,
  usePhoneCallController,
} from './PhoneCallOverlay';

export default function HubScreen() {
  const {
    gameState,
    pushDialog,
    advanceDay,
    completePhoneCall,
    toggleMissionBanner,
    manager,
  } = useGameStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeItem, setActiveItem] = useState<string | null>(null);

  const customContentActive = useMemo(() => isAdminContentActive(), []);
  const activeCallId = gameState?.story.activePhoneCall ?? null;

  const callCtrl = usePhoneCallController(activeCallId, (callId, flagVal) => {
    setMobileMenuOpen(false);
    completePhoneCall(callId, flagVal);
  });

  // Auto-open phone overlay ONLY on mobile viewports when an incoming call starts ringing
  useEffect(() => {
    if (activeCallId && window.matchMedia('(max-width: 700px)').matches) {
      setMobileMenuOpen(true);
    }
  }, [activeCallId]);

  if (!gameState || !manager) return null;

  const {
    day,
    money,
    fighters,
    schedule,
    gym,
    sponsors,
    actionPoints,
    maxActionPoints,
    dailyActionsUsed,
  } = gameState;

  const week = Math.ceil(day / 7);
  const daysToBills = 7 - ((day - 1) % 7);
  const nextFight = schedule.find((f) => f.day >= day);
  const overdueOrTodayFight = schedule.find((f) => f.day <= day);
  const hasFightToday = Boolean(overdueOrTodayFight);

  const gymLevels = getGymLevels();
  const currentGymDef = gymLevels.find((u) => u.level === gym.level);
  const gymLabel = currentGymDef?.name ?? 'Garage Gym';
  const nextUpgrade = gymLevels.find((u) => u.level === gym.level + 1);

  const avgMorale =
    fighters.length > 0
      ? Math.round(fighters.reduce((s, f) => s + f.morale, 0) / fighters.length)
      : 0;
  const moneyPercent = Math.min(100, Math.max(0, (money / 25000) * 100));
  const reputationPercent = Math.min(100, Math.max(0, gym.reputation));

  const highlightedApps = getHighlightedApps(gameState);

  // ── Actions (all close mobile overlay) ──

  const act = (fn: () => void) => () => {
    setMobileMenuOpen(false);
    fn();
  };

  const openFights = act(() => {
    if (overdueOrTodayFight) {
      const fighter = fighters.find((f) => f.id === overdueOrTodayFight.fighterId);
      pushDialog({
        speaker: 'ANNOUNCER',
        text: `FIGHT NIGHT! ${fighter?.name ?? 'Your fighter'} vs ${overdueOrTodayFight.opponent.name} at ${overdueOrTodayFight.venue}. The cage is waiting!`,
        choices: [
          { label: "LET'S FIGHT!", action: 'start_fight' },
          { label: 'Give me a second...', action: 'dismiss' },
        ],
      });
    } else if (nextFight) {
      const fighter = fighters.find((f) => f.id === nextFight.fighterId);
      const daysAway = nextFight.day - day;
      pushDialog({
        speaker: 'ARENA',
        text: `Next bout: ${fighter?.name ?? 'Your fighter'} vs ${nextFight.opponent.name} at ${nextFight.venue} in ${daysAway} day${daysAway !== 1 ? 's' : ''}.\nUse TRAIN or VISIT today, then tap >FORWARD to advance!`,
        choices: [
          { label: 'Advance 1 Day', action: 'advance_day' },
          { label: 'Back', action: 'dismiss' },
        ],
      });
    } else {
      pushDialog({
        speaker: 'ARENA',
        text: 'No fights booked yet! Talk to the PROMOTER to line up a bout and start earning purses.',
        choices: [
          { label: 'Call Promoter Now', action: 'open_calendar' },
          { label: 'Later', action: 'dismiss' },
        ],
      });
    }
  });

  const openGym = act(() => {
    const staffLabels: [keyof typeof gym.staff, string, string][] = [
      ['trainer', 'Trainer', '+Training'],
      ['cutman', 'Cutman', '-Injuries'],
      ['nutritionist', 'Nutritionist', '+Heal/Cardio'],
      ['scout', 'Scout', '+Talent/50% Off'],
    ];
    const staffList = staffLabels
      .map(([role, name]) => `${name}: ${gym.staff[role] ? '✓' : '✗'}`)
      .join(' | ');

    const choices: { label: string; action: string }[] = [];
    if (nextUpgrade) {
      choices.push({
        label: `Upgrade -> ${nextUpgrade.name} ($${nextUpgrade.upgradeCost.toLocaleString()})`,
        action: 'upgrade_gym',
      });
    }
    for (const [role, name, perk] of staffLabels) {
      if (!gym.staff[role]) {
        choices.push({
          label: `Hire ${name} ($${STAFF_COSTS[role]} • ${perk})`,
          action: `hire_${role}`,
        });
      }
    }
    choices.push({ label: 'Back', action: 'dismiss' });

    pushDialog({
      speaker: gymLabel.toUpperCase(),
      text: `Level ${gym.level} — "${gymLabel}" (Rent: $${gym.rent.toLocaleString()}/wk)\nRoster: ${fighters.length}/${gym.maxFighters} • Equipment: ${gym.equipment}%\nStaff: ${staffList}`,
      choices,
    });
  });

  const openTraining = act(() => {
    if (fighters.length === 0) {
      pushDialog({
        speaker: 'TRAINER',
        text: 'No fighters on the roster! Hit SCOUT to sign someone first.',
        choices: [
          { label: 'Open Scout', action: 'open_scout' },
          { label: 'Back', action: 'dismiss' },
        ],
      });
      return;
    }

    const cost = getGameSettings().trainingCost;
    if (fighters.length === 1) {
      const f = fighters[0];
      pushDialog({
        speaker: 'TRAINER',
        text: `${f.name} is wrapped and ready (${f.health}% HP, ${f.morale}% Morale).\nAP: ${actionPoints}/${maxActionPoints} • Session: $${cost} & 1 AP`,
        choices: [
          { label: `Striking (${f.stats.striking}/10)`, action: `train:${f.id}:striking` },
          { label: `Grappling (${f.stats.grappling}/10)`, action: `train:${f.id}:grappling` },
          {
            label: `Conditioning (${f.stats.conditioning}/10)`,
            action: `train:${f.id}:conditioning`,
          },
          { label: 'Ice Bath & Rest ($100 • +22 HP)', action: `rest:${f.id}` },
          { label: 'Skip', action: 'dismiss' },
        ],
      });
    } else {
      pushDialog({
        speaker: 'TRAINER',
        text: `Who are we putting through the grinder today? (AP: ${actionPoints}/${maxActionPoints} • $${cost}/session)`,
        choices: [
          ...fighters.map((f) => ({
            label: `${f.name.split('"')[0].trim()} (${f.health}% HP${f.injury !== 'none' ? ' · INJ' : ''})`,
            action: `select_train_fighter:${f.id}`,
          })),
          { label: 'Back', action: 'dismiss' },
        ],
      });
    }
  });

  const openScout = act(() => {
    pushDialog({
      speaker: 'SCOUT',
      text: `Yo boss! Got fresh underground prospects looking for a camp.${gym.staff.scout ? ' Your pro scout unlocked top-tier leads & 50% cheaper scouting!' : ''}`,
      choices: [
        { label: 'Browse Prospects', action: 'open_scout' },
        { label: 'Not now', action: 'dismiss' },
      ],
    });
  });

  const openOffice = act(() => {
    pushDialog({
      speaker: 'YOUR DESK',
      text: `Day ${day}, Week ${week} (${daysToBills}d until weekly bills).\nBank: $${money.toLocaleString()} • Roster: ${fighters.length}/${gym.maxFighters} • Sponsors: ${sponsors.length}`,
      choices: [
        { label: 'Fighter Roster', action: 'open_roster' },
        { label: 'Finances & Sponsors', action: 'open_finance' },
        { label: 'Mission Guide', action: 'story_recap' },
        { label: 'Save Game', action: 'save_game' },
        { label: 'Back', action: 'dismiss' },
      ],
    });
  });

  const openPromoter = act(() => {
    if (fighters.length === 0) {
      pushDialog({
        speaker: 'PROMOTER',
        text: "You can't book a fight with an empty gym, pal! Go scout a fighter first.",
        choices: [
          { label: 'Go to Scout', action: 'open_scout' },
          { label: 'Back', action: 'dismiss' },
        ],
      });
      return;
    }
    pushDialog({
      speaker: 'PROMOTER',
      text: `Gym Rep: ${gym.reputation}%. Got hungry matchups and fresh purses on the board. Ready to ink a bout?`,
      choices: [
        { label: 'View Fight Offers', action: 'open_calendar' },
        { label: 'Maybe later', action: 'dismiss' },
      ],
    });
  });

  const openVisits = act(() => {
    pushDialog({
      speaker: 'STREETS',
      text: `Work the city! Daily AP: ${actionPoints}/${maxActionPoints}. Pick a hustle to earn cash, fame, rep, or sponsors:`,
      choices: [
        ...STREET_HUSTLES.map((h) => {
          const used = dailyActionsUsed.includes(`hustle:${h.id}`);
          return {
            label: `${used ? '✓ ' : ''}${h.label} (${h.shortDesc})`,
            action: `hustle:${h.id}`,
          };
        }),
        { label: 'Head back', action: 'dismiss' },
      ],
    });
  });

  const openContracts = act(() => {
    const fighterLines =
      fighters.length > 0
        ? fighters
            .map((f) => `• ${f.name}: ${f.contractWeeksLeft}wk left, $${f.salary}/wk`)
            .join('\n')
        : 'No fighter contracts signed.';
    const sponsorLines =
      sponsors.length > 0
        ? `\n\nSPONSORS (${sponsors.length}/3):\n` +
          sponsors
            .map((s) => `• ${s.name}: +$${s.weeklyPayment}/wk, +$${s.fightBonus}/fight (${s.weeksLeft}wk)`)
            .join('\n')
        : '\n\nNo sponsors yet — use VISIT -> Pitch Local Sponsors!';

    pushDialog({
      speaker: 'CONTRACTS',
      text: `${fighterLines}${sponsorLines}`,
      choices: [
        { label: 'Manage Roster', action: 'open_roster' },
        { label: 'Finances', action: 'open_finance' },
        { label: 'Back', action: 'dismiss' },
      ],
    });
  });

  const handleForward = act(() => {
    advanceDay();
  });

  // ── App grid: 3x3 with corrected PROMOTER label + mission highlights ──
  const appGrid: {
    id: PhoneAppId;
    label: string;
    icon: string;
    action: () => void;
    alert: boolean;
  }[] = [
    { id: 'fights', label: 'FIGHTS', icon: '/icons/fights.svg', action: openFights, alert: hasFightToday },
    { id: 'gym', label: 'GYM', icon: '/icons/gym.svg', action: openGym, alert: false },
    { id: 'train', label: 'TRAIN', icon: '/icons/train.svg', action: openTraining, alert: false },
    { id: 'scout', label: 'SCOUT', icon: '/icons/scout.png', action: openScout, alert: false },
    { id: 'office', label: 'OFFICE', icon: '/icons/office.svg', action: openOffice, alert: false },
    { id: 'promoter', label: 'PROMOTER', icon: '/icons/promotor.svg', action: openPromoter, alert: false },
    { id: 'visit', label: 'VISIT', icon: '/icons/visits.svg', action: openVisits, alert: false },
    { id: 'contracts', label: 'CONTRACTS', icon: '/icons/contracts.svg', action: openContracts, alert: false },
    { id: 'forward', label: '>FORWARD', icon: '/icons/dayforward.svg', action: handleForward, alert: false },
  ];

  // ── Dock items with labels ──
  const dockItemsLabeled = [
    {
      label: 'Settings',
      icon: '/icons/settings.svg',
      action: act(() =>
        pushDialog({
          speaker: 'SETTINGS',
          text: `${manager.name} — Day ${day}, Week ${week}\n${gymLabel} (Lv.${gym.level})`,
          choices: [
            { label: 'Save Game', action: 'save_game' },
            { label: 'Mission Guide', action: 'story_recap' },
            { label: 'Open Game Builder', action: 'open_builder' },
            { label: 'Return to Title Screen', action: 'return_to_title' },
            { label: 'Back', action: 'dismiss' },
          ],
        }),
      ),
    },
    {
      label: 'News',
      icon: '/icons/notifications.svg',
      action: act(() => {
        const lines: string[] = [];
        if (overdueOrTodayFight) {
          lines.push(`🔥 FIGHT TODAY at ${overdueOrTodayFight.venue}!`);
        } else if (nextFight) {
          lines.push(
            `📅 Next fight in ${nextFight.day - day} day${nextFight.day - day !== 1 ? 's' : ''} (${nextFight.venue}).`,
          );
        } else {
          lines.push('📅 No fight booked — call PROMOTER!');
        }
        lines.push(`💸 Weekly bills due in ${daysToBills} day${daysToBills !== 1 ? 's' : ''}.`);
        const injured = fighters.filter((f) => f.injury !== 'none');
        if (injured.length > 0) {
          lines.push(
            `🩹 Injured: ${injured.map((f) => `${f.name} (${f.injuryDaysLeft}d)`).join(', ')}`,
          );
        }
        lines.push(`🤝 Active sponsors: ${sponsors.length}/3`);
        pushDialog({
          speaker: 'NEWS',
          text: lines.join('\n'),
          choices: [{ label: 'Got it', action: 'dismiss' }],
        });
      }),
    },
    {
      label: 'Goals',
      icon: '/icons/home.svg',
      action: act(() => {
        toggleMissionBanner();
      }),
    },
  ];

  const handleAppClick = (label: string, action: () => void) => {
    setActiveItem(label);
    action();
    setTimeout(() => setActiveItem(null), 200);
  };

  const isCustomPortraitOnly = !manager.sprite && Boolean(manager.portrait);

  const phoneUI = (
    <div
      className={`phone-device${
        activeCallId && callCtrl.phase === 'ringing' ? ' phone-device--ringing' : ''
      }`}
    >
      {/* Phone Bezel (CSS-only) */}
      <div className="phone-bezel-frame">
        {/* Inner bezel edge */}
        <div className="phone-inner-bezel">
          {/* Status Bar */}
          <div className="phone-status">
            <div className="phone-signal-bars">
              <div className="phone-signal-bar" style={{ height: 6 }} />
              <div className="phone-signal-bar" style={{ height: 8 }} />
              <div className="phone-signal-bar" style={{ height: 10 }} />
              <div className="phone-signal-bar" style={{ height: 12 }} />
            </div>
            <span className="phone-status-meta">
              AP {actionPoints}/{maxActionPoints} · D{day}
            </span>
            <div className="phone-battery">
              <div className="phone-battery-body">
                <div className="phone-battery-fill" />
              </div>
              <div className="phone-battery-cap" />
            </div>
          </div>

          {/* Screen Content: Incoming/Live Call OR 3x3 App Grid */}
          <div className="phone-content">
            {activeCallId ? (
              <PhoneCallScreen
                callId={activeCallId}
                phase={callCtrl.phase}
                elapsed={callCtrl.elapsed}
                declineCount={callCtrl.declineCount}
                declineNote={callCtrl.declineNote}
                onAnswer={callCtrl.handleAnswer}
                onDecline={callCtrl.handleDecline}
              />
            ) : (
              <div className="phone-app-grid">
                {appGrid.map((app) => {
                  const isMissionTarget = highlightedApps.has(app.id);
                  return (
                    <button
                      key={app.id}
                      type="button"
                      className={`phone-app${app.alert ? ' phone-app--alert' : ''}${
                        isMissionTarget ? ' phone-app--mission' : ''
                      }${activeItem === app.label ? ' phone-app--active' : ''}`}
                      onClick={() => handleAppClick(app.label, app.action)}
                    >
                      <div className="phone-app-icon">
                        <img src={app.icon} alt="" draggable={false} />
                      </div>
                      <span className="phone-app-label">{app.label}</span>
                      {app.alert && <span className="phone-app-badge">!</span>}
                      {!app.alert && isMissionTarget && (
                        <span className="phone-app-mission-pill">NEXT</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dock / Bottom Bar (hidden during live phone calls) */}
          {!activeCallId && (
            <div className="phone-dock">
              {dockItemsLabeled.map((d) => (
                <button
                  key={d.label}
                  type="button"
                  className="phone-dock-btn"
                  onClick={d.action}
                  title={d.label}
                >
                  <img src={d.icon} alt={d.label} draggable={false} />
                  <span className="phone-dock-label">{d.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Home Button Area */}
          <div className="phone-home-btn-area">
            <div className="phone-home-btn">
              <div className="phone-home-btn-inner" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="hub-root">
      {/* Office scene */}
      <div className="hub-office">
        <img src="/bg/office.png" alt="" className="hub-office-bg" />
        <div className="hub-character">
          {manager.sprite ? (
            <img src={manager.sprite} alt={manager.name} className="hub-character-img" />
          ) : manager.portrait ? (
            <img
              src={manager.portrait}
              alt={manager.name}
              className={`hub-character-img${
                isCustomPortraitOnly ? ' hub-character-img--portrait' : ''
              }`}
            />
          ) : (
            <div className="hub-character-placeholder">
              <div className="hub-character-silhouette">👤</div>
            </div>
          )}
        </div>
        <img src="/bg/desk.svg" alt="" className="hub-desk-fg" />

        {/* Top-left HUD */}
        <div className="hub-hud">
          <div className="hub-hud-row">
            <span className="hub-hud-label">Money</span>
            <div className="hub-hud-bar">
              <div
                className="hub-hud-fill hub-hud-fill--money"
                style={{ width: `${moneyPercent}%` }}
              />
            </div>
            <span className="hub-hud-value" style={{ color: money < 0 ? '#ef4444' : undefined }}>
              ${money.toLocaleString()}
            </span>
          </div>
          <div className="hub-hud-row">
            <span className="hub-hud-label">Morale</span>
            <div className="hub-hud-bar">
              <div
                className="hub-hud-fill hub-hud-fill--morale"
                style={{ width: `${avgMorale}%` }}
              />
            </div>
            <span className="hub-hud-value">{avgMorale}%</span>
          </div>
          <div className="hub-hud-row">
            <span className="hub-hud-label">Rep</span>
            <div className="hub-hud-bar">
              <div
                className="hub-hud-fill hub-hud-fill--rep"
                style={{ width: `${reputationPercent}%` }}
              />
            </div>
            <span className="hub-hud-value">{reputationPercent}%</span>
          </div>
          <div className="hub-hud-row hub-ap-row">
            <span className="hub-hud-label">AP</span>
            <div className="hub-ap-pips">
              {Array.from({ length: maxActionPoints }).map((_, idx) => (
                <span
                  key={idx}
                  className={`hub-ap-pip${idx < actionPoints ? ' hub-ap-pip--full' : ''}`}
                />
              ))}
            </div>
            <span className="hub-hud-value">
              {actionPoints}/{maxActionPoints}
            </span>
          </div>
        </div>

        {/* Top-right Story Objective Tracker */}
        <ObjectiveTracker />

        {/* Clickable Incoming Call Banner inside Office while phone is ringing */}
        {activeCallId && callCtrl.phase === 'ringing' && (
          <button
            type="button"
            className="hub-ringing-banner"
            onClick={callCtrl.handleAnswer}
          >
            <span className="hub-ringing-icon">☎</span>
            <span>WIFE IS CALLING — TAP TO ANSWER!</span>
          </button>
        )}

        {/* Bottom-left Day & Custom Content stack (no overlap!) */}
        <div className="hub-bottom-left">
          {customContentActive && (
            <div className="hub-custom-content-badge">Custom Content Active</div>
          )}
          <div className="hub-day-badge">
            DAY {day} &middot; WEEK {week}
          </div>
        </div>

        {/* Bottom-right Compact Status Widget */}
        <div className="hub-status-widget">
          <div className="hub-status-chip">
            <span className="hub-status-k">ROSTER</span>
            <span className="hub-status-v">
              {fighters.length}/{gym.maxFighters}
            </span>
          </div>
          <div className="hub-status-chip">
            <span className="hub-status-k">SPONSORS</span>
            <span className="hub-status-v">{sponsors.length}/3</span>
          </div>
          {hasFightToday ? (
            <button
              type="button"
              className="hub-status-chip hub-status-chip--fight-now"
              onClick={openFights}
            >
              🔥 FIGHT NIGHT!
            </button>
          ) : nextFight ? (
            <div className="hub-status-chip hub-status-chip--fight">
              🥊 IN {nextFight.day - day}D
            </div>
          ) : null}
        </div>

        {/* Mobile toggle (relocated cleanly to bottom-right!) */}
        <button
          type="button"
          className={`hub-phone-toggle${activeCallId ? ' hub-phone-toggle--ringing' : ''}`}
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open smartphone menu"
        >
          <img src="/icons/manage.svg" alt="Phone" draggable={false} />
          <span className="hub-phone-toggle-label">
            {activeCallId ? 'CALL!' : 'PHONE'}
          </span>
        </button>
      </div>

      {/* Desktop: phone floats in the right panel */}
      <div className="hub-phone-panel">{phoneUI}</div>

      {/* Mobile: full-screen phone overlay */}
      {mobileMenuOpen && (
        <div className="hub-phone-overlay" onClick={() => setMobileMenuOpen(false)}>
          <div className="hub-phone-overlay-inner" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="hub-phone-overlay-close"
              onClick={() => setMobileMenuOpen(false)}
            >
              ✕
            </button>
            {phoneUI}
          </div>
        </div>
      )}

      {/* High-readability Live Call Transcript Modal once answered */}
      {activeCallId && (
        <PhoneCallDialogueModal
          callId={activeCallId}
          phase={callCtrl.phase}
          elapsed={callCtrl.elapsed}
          beatIdx={callCtrl.beatIdx}
          chosenOption={callCtrl.chosenOption}
          manager={manager}
          gameState={gameState}
          onNextBeat={callCtrl.handleNextBeat}
          onChooseOption={callCtrl.handleChooseOption}
          onFinish={callCtrl.handleFinish}
        />
      )}
    </div>
  );
}
