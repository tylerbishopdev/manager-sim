import { create } from 'zustand';
import type { ManagerCharacter } from '../types';
import type {
  GameState,
  GameScreen,
  Fighter,
  ScheduledFight,
  DialogMessage,
  DialogChoice,
  WorldState,
  MapId,
  FightOutcome,
  SponsorDeal,
  WeeklyFinances,
  PhoneCallId,
  StoryState,
} from '../types/gameplay';
import { generateFighter } from '../services/fighterGen';
import {
  getScenarioPool,
  getSponsorPool,
  getGameSettings,
  getGymLevels,
} from '../services/contentResolver';
import {
  PHONE_CALLS,
  evaluateStoryState,
  formatStoryText,
} from '../data/storyline';
import { STREET_HUSTLES } from '../data/scenarios';
import {
  applyScenarioEffects,
  buildScenarioDialog,
  selectScenarioForDay,
} from '../services/scenarioEngine';

// ── Helpers ─────────────────────────────────────────────

const SAVE_KEY = 'mma_save';

function rng(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ── Staff cost/effects ──────────────────────────────────

export const STAFF_COSTS: Record<keyof GameState['gym']['staff'], number> = {
  trainer: 800,
  cutman: 500,
  nutritionist: 600,
  scout: 700,
};

export const STAFF_WEEKLY: Record<keyof GameState['gym']['staff'], number> = {
  trainer: 400,
  cutman: 250,
  nutritionist: 300,
  scout: 350,
};

// ── Save Helpers & Backwards-Compatible Migration ───────

export function hasSavedGame(): boolean {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed?.manager && parsed?.gameState);
  } catch {
    return false;
  }
}

export function getSavedGameSummary(): { managerName: string; day: number; money: number } | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.manager || !parsed?.gameState) return null;
    return {
      managerName: parsed.manager.name,
      day: parsed.gameState.day ?? 1,
      money: parsed.gameState.money ?? 0,
    };
  } catch {
    return null;
  }
}

function migrateGameState(raw: Partial<GameState>): GameState {
  const settings = getGameSettings();
  const maxAp = settings.dailyActionPoints ?? 3;
  const isReturningVeteran = (raw.day ?? 1) > 1;

  const defaultStory: StoryState = {
    chapter: isReturningVeteran ? 2 : 1,
    activeMissionId: isReturningVeteran ? 'land_first_sponsor' : 'answer_wife_call',
    completedMissions: isReturningVeteran ? ['answer_wife_call'] : [],
    flags: isReturningVeteran ? { wife_kickoff_done: true } : {},
    bannerCollapsed: false,
    activePhoneCall: isReturningVeteran ? null : 'wife_kickoff',
    callHistory: isReturningVeteran ? ['wife_kickoff'] : [],
  };

  const merged: GameState = {
    saveVersion: 2,
    day: raw.day ?? 1,
    week: raw.week ?? Math.ceil((raw.day ?? 1) / 7),
    money: raw.money ?? settings.startingMoney,
    totalEarnings: raw.totalEarnings ?? 0,
    totalSpent: raw.totalSpent ?? 0,
    actionPoints: raw.actionPoints ?? maxAp,
    maxActionPoints: raw.maxActionPoints ?? maxAp,
    dailyActionsUsed: raw.dailyActionsUsed ?? [],
    fighters: raw.fighters ?? [],
    schedule: raw.schedule ?? [],
    gym: raw.gym ?? {
      level: 1,
      reputation: settings.startingReputation,
      equipment: 30,
      rent: 500,
      maxFighters: 2,
      staff: { trainer: false, cutman: false, nutritionist: false, scout: false },
    },
    sponsors: raw.sponsors ?? [],
    events: raw.events ?? [],
    finances: raw.finances ?? [],
    world: raw.world ?? {
      currentMap: 'gym',
      playerX: 7,
      playerY: 8,
      playerDir: 'down',
      npcPositions: {},
    },
    activeScreen: raw.activeScreen === 'fight' || raw.activeScreen === 'prefight' ? 'overworld' : (raw.activeScreen ?? 'overworld'),
    dialogQueue: raw.dialogQueue ?? [],
    story: raw.story ? { ...defaultStory, ...raw.story } : defaultStory,
    championsWon: raw.championsWon ?? 0,
    fightHistory: raw.fightHistory ?? [],
    scenarioHistory: raw.scenarioHistory ?? {},
  };

  const prog = evaluateStoryState(merged);
  merged.story = { ...merged.story, ...prog };
  return merged;
}

// ── Initial State Factory ────────────────────────────────

function createInitialState(_manager: ManagerCharacter): GameState {
  const settings = getGameSettings();
  const gymLevels = getGymLevels();
  const lvl1 = gymLevels.find((g) => g.level === 1) ?? gymLevels[0];

  const starterFighter = generateFighter({
    tier: 'scrub',
    forceWeightClass: 'lightweight',
  });
  starterFighter.contractWeeksLeft = 12;
  starterFighter.salary = 300;
  starterFighter.morale = Math.max(40, Math.min(100, settings.startingMorale || 70));

  const maxAp = settings.dailyActionPoints ?? 3;

  return {
    saveVersion: 2,
    day: 1,
    week: 1,
    money: settings.startingMoney,
    totalEarnings: 0,
    totalSpent: 0,
    actionPoints: maxAp,
    maxActionPoints: maxAp,
    dailyActionsUsed: [],

    fighters: [starterFighter],
    schedule: [],
    gym: {
      level: lvl1?.level ?? 1,
      reputation: settings.startingReputation,
      equipment: 30,
      rent: lvl1?.weeklyRent ?? 500,
      maxFighters: lvl1?.capacity ?? 2,
      staff: { trainer: false, cutman: false, nutritionist: false, scout: false },
    },
    sponsors: [],
    events: [],
    finances: [],

    world: {
      currentMap: 'gym',
      playerX: 7,
      playerY: 8,
      playerDir: 'down',
      npcPositions: {},
    },
    activeScreen: 'overworld',
    // Day 1 kicks off cleanly with the ringing Wife phone call on the smartphone
    dialogQueue: [],
    story: {
      chapter: 1,
      activeMissionId: 'answer_wife_call',
      completedMissions: [],
      flags: {},
      bannerCollapsed: false,
      activePhoneCall: 'wife_kickoff',
      callHistory: [],
    },

    championsWon: 0,
    fightHistory: [],
    scenarioHistory: {},
  };
}

// ── Generate sponsor offer ───────────────────────────────

export function generateSponsor(gymLevel: number): SponsorDeal {
  const pool = getSponsorPool();
  const template = pick(pool);

  const weekly = rng(template.weeklyPaymentRange[0], template.weeklyPaymentRange[1]);
  const fightB = rng(template.fightBonusRange[0], template.fightBonusRange[1]);
  const weeks = rng(template.durationWeeksRange[0], template.durationWeeksRange[1]);

  const reqs: (string | undefined)[] = [
    undefined,
    undefined,
    'win_next_fight',
    'win_streak_2',
    gymLevel >= 3 ? 'title_holder' : undefined,
  ];

  return {
    id: 'sponsor-' + Date.now() + '-' + rng(0, 9999),
    name: template.name,
    weeklyPayment: weekly,
    fightBonus: fightB,
    weeksLeft: weeks,
    requirement: template.requirement ?? pick(reqs),
    requirementMet: true,
  };
}

// ── Compute win streak ──────────────────────────────────

function getWinStreak(history: FightOutcome[], fighterId: string): number {
  let streak = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].winnerId === fighterId) streak++;
    else break;
  }
  return streak;
}

// ── Training Result Interface ────────────────────────────

export interface TrainResult {
  ok: boolean;
  reason?: 'no_ap' | 'no_money' | 'no_fighter' | 'injured';
  improved?: boolean;
  hitCeiling?: boolean;
  newVal?: number;
  cost: number;
  message: string;
}

// ── Store Interface ──────────────────────────────────────

interface GameStore {
  manager: ManagerCharacter | null;
  gameState: GameState | null;
  gameStarted: boolean;

  startGame: (manager: ManagerCharacter) => void;
  loadSavedGame: () => boolean;
  saveGame: () => boolean;
  returnToTitle: () => void;

  // World
  setPlayerPos: (x: number, y: number) => void;
  setPlayerDir: (dir: WorldState['playerDir']) => void;
  changeMap: (map: MapId, x: number, y: number) => void;

  // Screens
  setScreen: (screen: GameScreen) => void;

  // Dialog
  pushDialog: (msg: DialogMessage) => void;
  popDialog: () => void;

  // Story & Phone Calls
  completePhoneCall: (callId: PhoneCallId, flagValue?: string) => void;
  toggleMissionBanner: () => void;
  setStoryFlag: (key: string, value: boolean | number | string) => void;
  syncStoryProgress: () => void;

  // Economy
  addMoney: (amount: number) => void;
  spendMoney: (amount: number) => boolean;

  // Roster & Fighter Actions
  addFighter: (fighter: Fighter) => void;
  removeFighter: (id: string) => void;
  updateFighter: (id: string, updates: Partial<Fighter>) => void;
  trainFighter: (
    fighterId: string,
    stat: 'striking' | 'grappling' | 'conditioning',
  ) => TrainResult;
  restFighter: (fighterId: string) => { ok: boolean; message: string };
  extendContract: (fighterId: string, weeks: number) => { ok: boolean; message: string };

  // City / Street Hustles
  runStreetHustle: (hustleId: string, fighterId?: string) => DialogMessage;

  // Scenario Choice Resolution
  resolveScenarioChoice: (choice: DialogChoice) => void;

  // Schedule
  addFight: (fight: ScheduledFight) => void;
  removeFight: (id: string) => void;

  // Day advancement
  advanceDay: () => void;

  // Fight
  recordFight: (outcome: FightOutcome) => void;

  // Gym
  upgradeGym: () => boolean;
  hireStaff: (role: keyof GameState['gym']['staff']) => boolean;

  // Direct state update
  updateGameState: (updater: (state: GameState) => Partial<GameState>) => void;
}

// ── Helper to sync story progression cleanly ────────────

function withSyncedStory(gs: GameState): GameState {
  const prog = evaluateStoryState(gs);
  return {
    ...gs,
    story: {
      ...gs.story,
      ...prog,
    },
  };
}

// ── Store ────────────────────────────────────────────────

export const useGameStore = create<GameStore>((set, get) => ({
  manager: null,
  gameState: null,
  gameStarted: false,

  startGame: (manager) => {
    set({
      manager,
      gameState: createInitialState(manager),
      gameStarted: true,
    });
  },

  loadSavedGame: () => {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed?.manager || !parsed?.gameState) return false;
      set({
        manager: parsed.manager,
        gameState: migrateGameState(parsed.gameState),
        gameStarted: true,
      });
      return true;
    } catch {
      return false;
    }
  },

  saveGame: () => {
    const { manager, gameState } = get();
    if (!manager || !gameState) return false;
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          manager,
          gameState: { ...gameState, saveVersion: 2 },
        }),
      );
      return true;
    } catch {
      return false;
    }
  },

  returnToTitle: () => {
    get().saveGame();
    set({ gameStarted: false });
  },

  setPlayerPos: (x, y) => {
    const gs = get().gameState;
    if (!gs) return;
    set({ gameState: { ...gs, world: { ...gs.world, playerX: x, playerY: y } } });
  },

  setPlayerDir: (dir) => {
    const gs = get().gameState;
    if (!gs) return;
    set({ gameState: { ...gs, world: { ...gs.world, playerDir: dir } } });
  },

  changeMap: (map, x, y) => {
    const gs = get().gameState;
    if (!gs) return;
    set({
      gameState: {
        ...gs,
        world: { ...gs.world, currentMap: map, playerX: x, playerY: y },
      },
    });
  },

  setScreen: (screen) => {
    const gs = get().gameState;
    if (!gs) return;
    const nextFlags =
      screen === 'scout'
        ? { ...gs.story.flags, scout_visited: true }
        : gs.story.flags;
    set({
      gameState: withSyncedStory({
        ...gs,
        activeScreen: screen,
        story: { ...gs.story, flags: nextFlags },
      }),
    });
  },

  pushDialog: (msg) => {
    const gs = get().gameState;
    if (!gs) return;
    set({ gameState: { ...gs, dialogQueue: [...gs.dialogQueue, msg] } });
  },

  popDialog: () => {
    const gs = get().gameState;
    if (!gs) return;
    set({ gameState: { ...gs, dialogQueue: gs.dialogQueue.slice(1) } });
  },

  // ── Story & Phone Calls ────────────────────────────────

  completePhoneCall: (callId, flagValue) => {
    const gs = get().gameState;
    const manager = get().manager;
    if (!gs) return;

    const script = PHONE_CALLS[callId];
    const nextFlags: Record<string, boolean | number | string> = {
      ...gs.story.flags,
    };

    if (callId === 'wife_kickoff') {
      nextFlags.wife_kickoff_done = true;
      if (flagValue) nextFlags.wife_cry_excuse = flagValue;
    } else if (callId === 'wife_after_first_win' || callId === 'wife_after_first_loss') {
      nextFlags.wife_first_fight_done = true;
      if (flagValue) nextFlags.wife_fight1_reply = flagValue;
    } else if (flagValue) {
      nextFlags[`call_${callId}`] = flagValue;
    }

    const callHistory = gs.story.callHistory.includes(callId)
      ? gs.story.callHistory
      : [...gs.story.callHistory, callId];

    const postDialog: DialogMessage | null = script
      ? {
          speaker: script.postCallDialog.speaker,
          text: formatStoryText(
            script.postCallDialog.text,
            gs,
            manager?.name ?? 'Boss',
          ),
          portrait: manager?.portrait,
          choices: [{ label: script.postCallDialog.ctaLabel, action: 'dismiss' }],
        }
      : null;

    const updated = withSyncedStory({
      ...gs,
      story: {
        ...gs.story,
        activePhoneCall: null,
        callHistory,
        flags: nextFlags,
      },
      dialogQueue: postDialog ? [postDialog, ...gs.dialogQueue] : gs.dialogQueue,
    });

    set({ gameState: updated });
  },

  toggleMissionBanner: () => {
    const gs = get().gameState;
    if (!gs) return;
    set({
      gameState: {
        ...gs,
        story: { ...gs.story, bannerCollapsed: !gs.story.bannerCollapsed },
      },
    });
  },

  setStoryFlag: (key, value) => {
    const gs = get().gameState;
    if (!gs) return;
    set({
      gameState: withSyncedStory({
        ...gs,
        story: {
          ...gs.story,
          flags: { ...gs.story.flags, [key]: value },
        },
      }),
    });
  },

  syncStoryProgress: () => {
    const gs = get().gameState;
    if (!gs) return;
    set({ gameState: withSyncedStory(gs) });
  },

  // ── Economy ────────────────────────────────────────────

  addMoney: (amount) => {
    const gs = get().gameState;
    if (!gs) return;
    set({
      gameState: {
        ...gs,
        money: gs.money + amount,
        totalEarnings: gs.totalEarnings + amount,
      },
    });
  },

  spendMoney: (amount) => {
    const gs = get().gameState;
    if (!gs) return false;
    if (gs.money < amount) return false;
    set({
      gameState: {
        ...gs,
        money: gs.money - amount,
        totalSpent: gs.totalSpent + amount,
      },
    });
    return true;
  },

  // ── Roster & Fighter Actions ───────────────────────────

  addFighter: (fighter) => {
    const gs = get().gameState;
    if (!gs) return;
    set({
      gameState: withSyncedStory({
        ...gs,
        fighters: [...gs.fighters, fighter],
      }),
    });
  },

  removeFighter: (id) => {
    const gs = get().gameState;
    if (!gs) return;
    set({
      gameState: withSyncedStory({
        ...gs,
        fighters: gs.fighters.filter((f) => f.id !== id),
        schedule: gs.schedule.filter((s) => s.fighterId !== id),
      }),
    });
  },

  updateFighter: (id, updates) => {
    const gs = get().gameState;
    if (!gs) return;
    set({
      gameState: {
        ...gs,
        fighters: gs.fighters.map((f) => (f.id === id ? { ...f, ...updates } : f)),
      },
    });
  },

  trainFighter: (fighterId, stat) => {
    const gs = get().gameState;
    const manager = get().manager;
    const settings = getGameSettings();
    const cost = settings.trainingCost;

    if (!gs) return { ok: false, reason: 'no_fighter', cost, message: 'No active game.' };
    const fighter = gs.fighters.find((f) => f.id === fighterId);
    if (!fighter) return { ok: false, reason: 'no_fighter', cost, message: 'Fighter not found.' };
    if (fighter.injury !== 'none') {
      return {
        ok: false,
        reason: 'injured',
        cost,
        message: `${fighter.name} is injured (${fighter.injuryDaysLeft}d left). Give them a Rest session or advance days to heal.`,
      };
    }
    if (gs.actionPoints < 1) {
      return {
        ok: false,
        reason: 'no_ap',
        cost,
        message: 'Out of daily Action Points (0 AP left)! Tap >FORWARD to start a fresh day with 3 AP.',
      };
    }
    if (gs.money < cost) {
      return {
        ok: false,
        reason: 'no_money',
        cost,
        message: `You need $${cost} for a training session. Hit VISIT for a quick cash hustle!`,
      };
    }

    const gymLevels = getGymLevels();
    const currentGymLevel = gymLevels.find((l) => l.level === gs.gym.level);
    const gymBonus = currentGymLevel?.trainingBonus ?? 0;
    const equipBonus = Math.floor((gs.gym.equipment - 30) / 10) * 2;
    const hasTrainer = gs.gym.staff.trainer;
    const hasNutri = gs.gym.staff.nutritionist && stat === 'conditioning';

    const basePct = hasTrainer ? settings.trainingSuccessMax : settings.trainingSuccessBase;
    const successChance = Math.min(96, basePct + gymBonus + equipBonus + (hasNutri ? 8 : 0)) / 100;
    const success = Math.random() < successChance;

    const charismaMoraleBonus = manager ? Math.max(0, Math.floor((manager.charisma - 5) / 2)) : 0;

    let updatedFighter = { ...fighter };
    let message = '';
    let improved = false;
    let hitCeiling = false;
    let newVal = fighter.stats[stat];

    if (fighter.stats[stat] >= fighter.potential[stat]) {
      hitCeiling = true;
      updatedFighter.morale = Math.min(100, fighter.morale + 2);
      message = `${fighter.name} has hit their current ceiling in ${stat} (${fighter.stats[stat]}/10). Book fights to sharpen their real-world ceiling! (-$${cost}, -1 AP)`;
    } else if (success) {
      const gain = hasTrainer || hasNutri ? settings.statGainMax : settings.statGainMin;
      newVal = Math.min(fighter.potential[stat], Math.min(10, +(fighter.stats[stat] + gain).toFixed(1)));
      improved = true;
      updatedFighter = {
        ...fighter,
        stats: { ...fighter.stats, [stat]: newVal },
        morale: Math.min(100, fighter.morale + 5 + charismaMoraleBonus),
      };
      message = `Sharp session! ${fighter.name}'s ${stat.toUpperCase()} climbed to ${newVal}/10 (+${gain}).${hasTrainer ? ' Your trainer dialed it in!' : ''} (-$${cost}, -1 AP)`;
    } else {
      updatedFighter = {
        ...fighter,
        morale: Math.max(0, fighter.morale - 3),
      };
      message = `Grindy session — ${fighter.name} looked sluggish and made no breakthrough today. (-$${cost}, -1 AP)`;
    }

    const trainingsCount = Number(gs.story.flags.trainings_completed ?? 0) + 1;

    set({
      gameState: withSyncedStory({
        ...gs,
        money: gs.money - cost,
        totalSpent: gs.totalSpent + cost,
        actionPoints: gs.actionPoints - 1,
        fighters: gs.fighters.map((f) => (f.id === fighterId ? updatedFighter : f)),
        story: {
          ...gs.story,
          flags: {
            ...gs.story.flags,
            trainings_completed: trainingsCount,
          },
        },
      }),
    });

    return { ok: true, improved, hitCeiling, newVal, cost, message };
  },

  restFighter: (fighterId) => {
    const gs = get().gameState;
    if (!gs) return { ok: false, message: 'No active game.' };
    const fighter = gs.fighters.find((f) => f.id === fighterId);
    if (!fighter) return { ok: false, message: 'Fighter not found.' };
    if (gs.actionPoints < 1) {
      return { ok: false, message: 'Out of AP today! Tap >FORWARD for a fresh day.' };
    }
    const cost = 100;
    if (gs.money < cost) {
      return { ok: false, message: `Need $${cost} for sports massage & ice bath.` };
    }

    const newInjuryDays = Math.max(0, fighter.injuryDaysLeft - 2);
    const updated: Fighter = {
      ...fighter,
      health: Math.min(100, fighter.health + 22),
      morale: Math.min(100, fighter.morale + 12),
      injuryDaysLeft: newInjuryDays,
      injury: newInjuryDays === 0 ? 'none' : fighter.injury,
    };

    set({
      gameState: {
        ...gs,
        money: gs.money - cost,
        totalSpent: gs.totalSpent + cost,
        actionPoints: gs.actionPoints - 1,
        fighters: gs.fighters.map((f) => (f.id === fighterId ? updated : f)),
      },
    });

    return {
      ok: true,
      message: `${fighter.name} hit the ice bath & recovery table! HP -> ${updated.health}%, Morale -> ${updated.morale}%${fighter.injury !== 'none' && newInjuryDays === 0 ? ' — Injury CLEARED!' : ''}. (-$${cost}, -1 AP)`,
    };
  },

  extendContract: (fighterId, weeks) => {
    const gs = get().gameState;
    const manager = get().manager;
    if (!gs) return { ok: false, message: 'No active game.' };
    const fighter = gs.fighters.find((f) => f.id === fighterId);
    if (!fighter) return { ok: false, message: 'Fighter not found.' };

    const negDiscount = manager ? Math.max(0.7, 1 - (manager.negotiation - 5) * 0.05) : 1;
    const cost = Math.max(150, Math.round(fighter.salary * weeks * 0.25 * negDiscount));
    if (gs.money < cost) {
      return { ok: false, message: `Need $${cost.toLocaleString()} renewal bonus to extend ${fighter.name} by ${weeks} weeks.` };
    }

    set({
      gameState: {
        ...gs,
        money: gs.money - cost,
        totalSpent: gs.totalSpent + cost,
        fighters: gs.fighters.map((f) =>
          f.id === fighterId
            ? {
                ...f,
                contractWeeksLeft: f.contractWeeksLeft + weeks,
                morale: Math.min(100, f.morale + 10),
              }
            : f,
        ),
      },
    });

    return {
      ok: true,
      message: `Extended ${fighter.name} for +${weeks} weeks (bonus $${cost.toLocaleString()})! Morale +10.`,
    };
  },

  // ── Street Hustles (VISIT App) ─────────────────────────

  runStreetHustle: (hustleId, fighterId) => {
    const gs = get().gameState;
    const manager = get().manager;
    if (!gs) return { speaker: 'STREETS', text: 'No active game.' };

    const hustle = STREET_HUSTLES.find((h) => h.id === hustleId);
    if (!hustle) return { speaker: 'STREETS', text: 'Unknown hustle.' };

    const actionKey = `hustle:${hustleId}`;
    if (gs.dailyActionsUsed.includes(actionKey)) {
      return {
        speaker: 'STREETS',
        text: `You already ran "${hustle.label}" today. Try a different hustle or tap >FORWARD for tomorrow!`,
      };
    }

    if (gs.actionPoints < hustle.apCost) {
      return {
        speaker: 'STREETS',
        text: 'Out of daily Action Points (0 AP)! Tap >FORWARD to advance to tomorrow and refill 3 AP.',
      };
    }

    if (gs.money < hustle.moneyCost) {
      return {
        speaker: 'STREETS',
        text: `You need $${hustle.moneyCost} up front for "${hustle.label}".`,
      };
    }

    const fighter =
      gs.fighters.find((f) => f.id === fighterId) ?? gs.fighters[0] ?? null;
    if (hustle.needsFighter && !fighter) {
      return {
        speaker: 'STREETS',
        text: 'You need at least one fighter on your roster for this hustle. Hit SCOUT first!',
      };
    }

    const charisma = manager?.charisma ?? 5;
    const negotiation = manager?.negotiation ?? 5;

    let money = gs.money - hustle.moneyCost;
    let totalEarnings = gs.totalEarnings;
    let totalSpent = gs.totalSpent + hustle.moneyCost;
    let gym = { ...gs.gym };
    let fighters = gs.fighters.map((f) => ({ ...f }));
    let sponsors = [...gs.sponsors];
    let activePhoneCall = gs.story.activePhoneCall;
    let speaker = 'STREETS';
    let text = '';

    switch (hustleId) {
      case 'flyers': {
        const repGain = rng(2, 4) + (charisma >= 7 ? 1 : 0);
        const fameGain = rng(3, 6);
        gym.reputation = Math.min(100, gym.reputation + repGain);
        fighters = fighters.map((f) => ({ ...f, fame: Math.min(100, f.fame + fameGain) }));
        speaker = 'SCOUT';
        text = `You plastered flyers on every windshield from the laundromat to the sports bar! Gym Rep +${repGain}, Roster Fame +${fameGain}. (-$${hustle.moneyCost}, -1 AP)`;
        break;
      }

      case 'pitch_sponsor': {
        speaker = 'SPONSOR';
        if (sponsors.length >= 3) {
          const bonus = rng(300, 500) + negotiation * 25;
          money += bonus;
          totalEarnings += bonus;
          text = `Your sponsor slots are maxed out (3/3), so you pitched a one-off shoutout instead — pocketed +$${bonus}! (-1 AP)`;
        } else {
          const chance = Math.min(
            0.85,
            0.35 + charisma * 0.04 + negotiation * 0.02 + gym.reputation * 0.005,
          );
          if (Math.random() < chance) {
            const deal = generateSponsor(gym.level);
            sponsors.push(deal);
            text = `BOOM! ${deal.name} signed on! $${deal.weeklyPayment}/week + $${deal.fightBonus}/fight bonus for ${deal.weeksLeft} weeks! (-1 AP)`;
            if (
              gs.sponsors.length === 0 &&
              !gs.story.callHistory.includes('wife_first_sponsor') &&
              !activePhoneCall
            ) {
              activePhoneCall = 'wife_first_sponsor';
            }
          } else {
            const smallCash = rng(80, 160);
            money += smallCash;
            totalEarnings += smallCash;
            gym.reputation = Math.min(100, gym.reputation + 1);
            text = `No long-term contract yet, but a taco truck owner slipped you $${smallCash} for a gym sticker. Rep +1! (Higher Charisma & Rep boost sponsor odds.) (-1 AP)`;
          }
        }
        break;
      }

      case 'sparring_showcase': {
        speaker = 'PROMOTER';
        const target = fighter!;
        const payout = rng(280, 520) + Math.round(target.stats.striking * 25) + negotiation * 15;
        const hpCost = rng(5, 11);
        money += payout;
        totalEarnings += payout;
        fighters = fighters.map((f) =>
          f.id === target.id
            ? {
                ...f,
                health: Math.max(25, f.health - hpCost),
                fame: Math.min(100, f.fame + 3),
              }
            : f,
        );
        text = `${target.name} put on a gritty back-alley pad & sparring showcase for local fight fans! Earned +$${payout.toLocaleString()}, Fame +3, HP -${hpCost}. (-1 AP)`;
        break;
      }

      case 'podcast': {
        speaker = 'MEDIA';
        const target = fighter!;
        const fameGain = rng(5, 9) + Math.floor(charisma / 3);
        const repGain = rng(1, 3);
        const moraleGain = rng(5, 9);
        gym.reputation = Math.min(100, gym.reputation + repGain);
        fighters = fighters.map((f) =>
          f.id === target.id
            ? {
                ...f,
                fame: Math.min(100, f.fame + fameGain),
                morale: Math.min(100, f.morale + moraleGain),
              }
            : f,
        );
        text = `You and ${target.name} crushed it on "Garage Cage Radio"! Fans loved the trash talk. Fame +${fameGain}, Morale +${moraleGain}, Rep +${repGain}. (-1 AP)`;
        break;
      }

      case 'spy_rival': {
        speaker = 'RIVAL';
        const target = fighter!;
        const statPick = pick(['striking', 'grappling', 'conditioning'] as const);
        const canBoost = target.stats[statPick] < target.potential[statPick];
        if (canBoost) {
          const newVal = Math.min(
            target.potential[statPick],
            +(target.stats[statPick] + 0.4).toFixed(1),
          );
          fighters = fighters.map((f) =>
            f.id === target.id
              ? { ...f, stats: { ...f.stats, [statPick]: newVal }, morale: Math.min(100, f.morale + 5) }
              : f,
          );
          text = `You filmed rival Apex Gym drills from the parking lot and broke down the tape! ${target.name}'s ${statPick.toUpperCase()} improved to ${newVal}/10! (-$${hustle.moneyCost}, -1 AP)`;
        } else {
          gym.reputation = Math.min(100, gym.reputation + 4);
          text = `You uncovered rival camp secrets and leaked them to a fight blog! Gym Rep +4. (-$${hustle.moneyCost}, -1 AP)`;
        }
        break;
      }

      case 'recovery_run': {
        speaker = 'TRAINER';
        fighters = fighters.map((f) => {
          const newInj = Math.max(0, f.injuryDaysLeft - 1);
          return {
            ...f,
            health: Math.min(100, f.health + 20),
            morale: Math.min(100, f.morale + 10),
            injuryDaysLeft: newInj,
            injury: newInj === 0 ? 'none' : f.injury,
          };
        });
        text = `Bags of ice, electrolytes, and foam rollers for the whole squad! Every fighter gained +20 HP and +10 Morale. (-$${hustle.moneyCost}, -1 AP)`;
        break;
      }
    }

    set({
      gameState: withSyncedStory({
        ...gs,
        money,
        totalEarnings,
        totalSpent,
        gym,
        fighters,
        sponsors,
        actionPoints: gs.actionPoints - hustle.apCost,
        dailyActionsUsed: [...gs.dailyActionsUsed, actionKey],
        story: {
          ...gs.story,
          activePhoneCall,
          flags: {
            ...gs.story.flags,
            hustle_completed: true,
          },
        },
      }),
    });

    return { speaker, text };
  },

  // ── Scenario Choice Resolution ─────────────────────────

  resolveScenarioChoice: (choice) => {
    const gs = get().gameState;
    if (!gs) return;

    const effects = choice.effects ?? [];
    const { nextState, summaryParts, targetScreen, newSponsor } = applyScenarioEffects(
      effects,
      gs,
      {
        targetFighterId: choice.targetFighterId,
        generateSponsor,
      },
    );

    const nextFlags = choice.storyFlag
      ? { ...gs.story.flags, [choice.storyFlag.key]: choice.storyFlag.value }
      : gs.story.flags;

    let activePhoneCall = gs.story.activePhoneCall;
    if (
      newSponsor &&
      gs.sponsors.length === 0 &&
      !gs.story.callHistory.includes('wife_first_sponsor') &&
      !activePhoneCall
    ) {
      activePhoneCall = 'wife_first_sponsor';
    }

    const followUpDialogs: DialogMessage[] = [];
    if (choice.followUpText || summaryParts.length > 0) {
      const summaryLine =
        summaryParts.length > 0 ? `\n\n[ ${summaryParts.join('  •  ')} ]` : '';
      followUpDialogs.push({
        speaker: choice.followUpSpeaker ?? 'OUTCOME',
        text: `${choice.followUpText ?? 'Decision made.'}${summaryLine}`,
      });
    }

    set({
      gameState: withSyncedStory({
        ...gs,
        ...nextState,
        activeScreen: targetScreen ?? gs.activeScreen,
        story: {
          ...gs.story,
          activePhoneCall,
          flags: nextFlags,
        },
        dialogQueue: [...followUpDialogs, ...gs.dialogQueue],
      }),
    });
  },

  // ── Schedule ───────────────────────────────────────────

  addFight: (fight) => {
    const gs = get().gameState;
    if (!gs) return;
    set({
      gameState: withSyncedStory({
        ...gs,
        schedule: [...gs.schedule, fight],
      }),
    });
  },

  removeFight: (id) => {
    const gs = get().gameState;
    if (!gs) return;
    set({ gameState: { ...gs, schedule: gs.schedule.filter((f) => f.id !== id) } });
  },

  // ── ADVANCE DAY (fixed weekly tick, AP refill, branching scenarios) ──

  advanceDay: () => {
    const gs = get().gameState;
    const manager = get().manager;
    if (!gs) return;

    const prevWeek = Math.ceil(gs.day / 7);
    const newDay = gs.day + 1;
    const newWeek = Math.ceil(newDay / 7);
    const isNewWeek = newWeek > prevWeek; // triggers cleanly on Day 8, 15, 22...
    const dialogs: DialogMessage[] = [];

    // ── 1. Heal fighters, tick injuries ──
    let fighters = gs.fighters.map((f) => ({
      ...f,
      health: Math.min(100, f.health + (gs.gym.staff.nutritionist ? 6 : 3)),
      injuryDaysLeft: Math.max(0, f.injuryDaysLeft - 1),
      injury: f.injuryDaysLeft <= 1 ? ('none' as const) : f.injury,
    }));

    let money = gs.money;
    let totalEarnings = gs.totalEarnings;
    let totalSpent = gs.totalSpent;
    let sponsors = [...gs.sponsors];
    const gym = { ...gs.gym };
    const scenarioHistory = { ...(gs.scenarioHistory ?? {}) };
    let finances = [...gs.finances];

    // ── 2. Weekly tick (contracts, bills, sponsor payouts) ──
    if (isNewWeek) {
      fighters = fighters.map((f) => ({
        ...f,
        contractWeeksLeft: f.contractWeeksLeft - 1,
      }));

      const expired = fighters.filter((f) => f.contractWeeksLeft <= 0);
      if (expired.length > 0) {
        fighters = fighters.filter((f) => f.contractWeeksLeft > 0);
        for (const f of expired) {
          dialogs.push({
            speaker: 'FRONT DESK',
            text: `${f.name}'s contract expired and they've left the gym.`,
          });
        }
      }

      const salaries = fighters.reduce((sum, f) => sum + f.salary, 0);
      const staffCost = (Object.entries(gs.gym.staff) as [keyof GameState['gym']['staff'], boolean][])
        .filter(([, hired]) => hired)
        .reduce((sum, [role]) => sum + (STAFF_WEEKLY[role] ?? 0), 0);

      const totalExpenses = salaries + gs.gym.rent + staffCost;
      money -= totalExpenses;
      totalSpent += totalExpenses;

      // Sponsor weekly income + expiration
      sponsors = sponsors.map((s) => ({ ...s, weeksLeft: s.weeksLeft - 1 }));
      const activeSponsors = sponsors.filter((s) => s.weeksLeft > 0 && s.requirementMet);
      const sponsorIncome = activeSponsors.reduce((sum, s) => sum + s.weeklyPayment, 0);
      money += sponsorIncome;
      totalEarnings += sponsorIncome;

      const expiredSponsors = sponsors.filter((s) => s.weeksLeft <= 0);
      sponsors = sponsors.filter((s) => s.weeksLeft > 0);

      for (const s of expiredSponsors) {
        dialogs.push({
          speaker: 'FRONT DESK',
          text: `Sponsorship deal with ${s.name} has ended.`,
        });
      }

      // Check sponsor requirements
      sponsors = sponsors.map((s) => {
        if (!s.requirement) return { ...s, requirementMet: true };
        let met = true;
        if (s.requirement === 'win_next_fight') met = true;
        if (s.requirement === 'win_streak_2') {
          met = fighters.some((f) => getWinStreak(gs.fightHistory, f.id) >= 2);
        }
        if (s.requirement === 'title_holder') {
          met = fighters.some((f) => f.titleHolder);
        }
        return { ...s, requirementMet: met };
      });

      const financeRecord: WeeklyFinances = {
        week: newWeek,
        income: { purses: 0, ppv: 0, tickets: 0, merch: 0, sponsors: sponsorIncome },
        expenses: {
          salaries,
          gymRent: gs.gym.rent,
          equipment: 0,
          medical: 0,
          scouting: 0,
          travel: 0,
          staff: staffCost,
        },
      };
      finances = [...finances, financeRecord];

      const netWeek = sponsorIncome - totalExpenses;
      dialogs.push({
        speaker: 'ACCOUNTANT',
        text: `WEEK ${prevWeek} BILLS SETTLED!\nRent: -$${gs.gym.rent.toLocaleString()} | Salaries: -$${salaries.toLocaleString()}${staffCost > 0 ? ` | Staff: -$${staffCost.toLocaleString()}` : ''}${sponsorIncome > 0 ? ` | Sponsors: +$${sponsorIncome.toLocaleString()}` : ''}\nNet: ${netWeek >= 0 ? '+' : '-'}$${Math.abs(netWeek).toLocaleString()} — Balance: $${money.toLocaleString()}`,
      });

      if (money < 0) {
        dialogs.push({
          speaker: 'WIFE',
          text: `You're $${Math.abs(money).toLocaleString()} in the red! Book a fight or hustle cash immediately before I pack your bags!`,
        });
      }
    }

    // Build intermediate state for scenario & story checks
    const nextStateBase: GameState = {
      ...gs,
      day: newDay,
      week: newWeek,
      money,
      totalEarnings,
      totalSpent,
      actionPoints: gs.maxActionPoints,
      dailyActionsUsed: [],
      fighters,
      sponsors,
      gym,
      finances,
      scenarioHistory,
    };

    // ── 3. Check Fight Day (single authoritative check, including weekly rollover days) ──
    const todaysFight = gs.schedule.find((f) => f.day <= newDay);
    if (todaysFight) {
      const fName = fighters.find((f) => f.id === todaysFight.fighterId)?.name ?? 'Your fighter';
      dialogs.push({
        speaker: 'PROMOTER',
        text: `FIGHT NIGHT! ${fName} vs ${todaysFight.opponent.name} at ${todaysFight.venue}. The cage door is open — ready to walk out?!`,
        choices: [
          { label: 'GO TO ARENA!', action: 'start_fight' },
          { label: 'Give me a minute', action: 'dismiss' },
        ],
      });
    } else {
      // ── 4. Branching Scenario Engine (only on non-fight days so fight night isn't buried) ──
      const scenarioPool = getScenarioPool();
      const scenario = selectScenarioForDay(scenarioPool, nextStateBase, newDay, isNewWeek);
      if (scenario) {
        scenarioHistory[scenario.id] = newDay;
        dialogs.push(buildScenarioDialog(scenario, nextStateBase, manager?.name ?? 'Boss'));
      }
    }

    // ── 5. Conditional Wife Rent Warning Call (Day 5-6 if low cash & no fights yet) ──
    let activePhoneCall = gs.story.activePhoneCall;
    if (
      !activePhoneCall &&
      newDay >= 5 &&
      newDay <= 7 &&
      money < 2200 &&
      gs.fightHistory.length === 0 &&
      !gs.story.callHistory.includes('wife_rent_warning')
    ) {
      activePhoneCall = 'wife_rent_warning';
    }

    set({
      gameState: withSyncedStory({
        ...nextStateBase,
        scenarioHistory,
        story: {
          ...gs.story,
          activePhoneCall,
        },
        dialogQueue: [...gs.dialogQueue, ...dialogs],
      }),
    });
    get().saveGame();
  },

  // ── RECORD FIGHT (fixed rep bug, title shot, wife check-in call) ──

  recordFight: (outcome) => {
    const gs = get().gameState;
    const manager = get().manager;
    if (!gs) return;

    const dialogs: DialogMessage[] = [];
    const scheduled = gs.schedule.find((s) => s.id === outcome.fightId);
    const charismaFameMult = manager ? 1 + Math.max(0, (manager.charisma - 5) * 0.06) : 1;

    let championsWon = gs.championsWon;

    const fighters = gs.fighters.map((f) => {
      if (f.id !== outcome.winnerId && f.id !== outcome.loserId) return f;

      const won = f.id === outcome.winnerId;
      const rawFame = outcome.fameGain * (won ? charismaFameMult : 0.4);
      const fameChange = Math.round(rawFame);

      // Stat growth from fight experience (also gently raises potential ceiling on wins!)
      const statGrowth = won ? 0.3 : 0.1;
      const newStats = {
        striking: Math.min(10, +(f.stats.striking + (Math.random() < 0.45 ? statGrowth : 0)).toFixed(1)),
        grappling: Math.min(10, +(f.stats.grappling + (Math.random() < 0.45 ? statGrowth : 0)).toFixed(1)),
        conditioning: Math.min(10, +(f.stats.conditioning + (Math.random() < 0.35 ? statGrowth : 0)).toFixed(1)),
        durability: Math.min(10, +(f.stats.durability + (Math.random() < 0.25 ? statGrowth : 0)).toFixed(1)),
      };
      const newPotential = won
        ? {
            striking: Math.min(10, +(f.potential.striking + 0.1).toFixed(1)),
            grappling: Math.min(10, +(f.potential.grappling + 0.1).toFixed(1)),
            conditioning: Math.min(10, +(f.potential.conditioning + 0.1).toFixed(1)),
            durability: Math.min(10, +(f.potential.durability + 0.1).toFixed(1)),
          }
        : f.potential;

      // Ranking change (positive = improvement)
      let newRanking = f.ranking;
      let titleHolder = f.titleHolder;

      if (won && outcome.rankingChange > 0) {
        if (newRanking === null) newRanking = 15;
        else newRanking = Math.max(1, newRanking - outcome.rankingChange);

        // If already #1 contender and wins a big fight, capture the belt!
        if (
          f.ranking === 1 &&
          !f.titleHolder &&
          ((scheduled?.prestige ?? 1) >= 4 || scheduled?.isMainEvent)
        ) {
          titleHolder = true;
          championsWon += 1;
          dialogs.push({
            speaker: 'ANNOUNCER',
            text: `AND NEW!! ${f.name} IS THE UNDISPUTED WORLD CHAMPION!! Your gym is officially legendary!`,
          });
        }
      } else if (!won) {
        if (newRanking !== null) {
          newRanking = newRanking + Math.abs(outcome.rankingChange);
          if (newRanking > 15) newRanking = null;
        }
      }

      // Injury from fight (cutman reduces recovery time!)
      const cutmanMult = gs.gym.staff.cutman ? 0.6 : 1;
      const baseInjuryDays =
        outcome.injuryToPlayer === 'minor'
          ? rng(3, 6)
          : outcome.injuryToPlayer === 'major'
            ? rng(9, 16)
            : outcome.injuryToPlayer === 'critical'
              ? rng(20, 35)
              : 0;
      const injuryDays = baseInjuryDays > 0 ? Math.max(1, Math.round(baseInjuryDays * cutmanMult)) : 0;

      return {
        ...f,
        wins: won ? f.wins + 1 : f.wins,
        losses: won ? f.losses : f.losses + 1,
        knockouts:
          won && (outcome.result === 'ko' || outcome.result === 'tko')
            ? f.knockouts + 1
            : f.knockouts,
        fame: Math.max(0, Math.min(100, f.fame + fameChange)),
        morale: Math.max(0, Math.min(100, f.morale + (won ? 15 : -15))),
        health: won ? Math.max(45, f.health - rng(10, 22)) : Math.max(25, f.health - rng(18, 35)),
        ranking: newRanking,
        titleHolder,
        injury: outcome.injuryToPlayer,
        injuryDaysLeft: injuryDays,
        stats: newStats,
        potential: newPotential,
      };
    });

    const myFighter = fighters.find(
      (f) => f.id === outcome.winnerId || f.id === outcome.loserId,
    );
    const playerWon = Boolean(myFighter && outcome.winnerId === myFighter.id);

    if (myFighter?.ranking && myFighter.ranking <= 3 && !myFighter.titleHolder) {
      dialogs.push({
        speaker: 'ANNOUNCER',
        text: `${myFighter.name} is now ranked #${myFighter.ranking}! ${myFighter.ranking === 1 ? 'TITLE SHOT READY — book a high-prestige bout to claim the belt!' : 'Keep climbing toward the belt!'}`,
      });
    }

    // Fixed reputation bug: wins raise rep, losses gently dip rep
    const repDelta = playerWon ? rng(2, 5) : -rng(1, 2);
    const nextRep = Math.max(0, Math.min(100, gs.gym.reputation + repDelta));

    // Trigger Wife check-in phone call right after Fight #1!
    let activePhoneCall = gs.story.activePhoneCall;
    if (gs.fightHistory.length === 0) {
      const checkInId: PhoneCallId = playerWon
        ? 'wife_after_first_win'
        : 'wife_after_first_loss';
      if (!gs.story.callHistory.includes(checkInId)) {
        activePhoneCall = checkInId;
      }
    }

    set({
      gameState: withSyncedStory({
        ...gs,
        championsWon,
        fightHistory: [...gs.fightHistory, outcome],
        money: gs.money + outcome.earnings.total,
        totalEarnings: gs.totalEarnings + Math.max(0, outcome.earnings.total),
        schedule: gs.schedule.filter((f) => f.id !== outcome.fightId),
        fighters,
        gym: { ...gs.gym, reputation: nextRep },
        story: {
          ...gs.story,
          activePhoneCall,
        },
        dialogQueue: [...gs.dialogQueue, ...dialogs],
      }),
    });
    get().saveGame();
  },

  // ── GYM UPGRADE (wired to getGymLevels()) ──────────────

  upgradeGym: () => {
    const gs = get().gameState;
    if (!gs) return false;

    const levels = getGymLevels();
    const next = levels.find((u) => u.level === gs.gym.level + 1);
    if (!next || gs.money < next.upgradeCost) return false;

    set({
      gameState: withSyncedStory({
        ...gs,
        money: gs.money - next.upgradeCost,
        totalSpent: gs.totalSpent + next.upgradeCost,
        gym: {
          ...gs.gym,
          level: next.level,
          rent: next.weeklyRent,
          maxFighters: next.capacity,
          equipment: Math.min(100, gs.gym.equipment + 20),
          reputation: Math.min(100, gs.gym.reputation + 8),
        },
      }),
    });
    return true;
  },

  // ── HIRE STAFF ─────────────────────────────────────────

  hireStaff: (role) => {
    const gs = get().gameState;
    if (!gs) return false;
    if (gs.gym.staff[role]) return false;

    const cost = STAFF_COSTS[role] ?? 500;
    if (gs.money < cost) return false;

    set({
      gameState: {
        ...gs,
        money: gs.money - cost,
        totalSpent: gs.totalSpent + cost,
        gym: {
          ...gs.gym,
          staff: { ...gs.gym.staff, [role]: true },
        },
      },
    });
    return true;
  },

  updateGameState: (updater) => {
    const gs = get().gameState;
    if (!gs) return;
    set({ gameState: withSyncedStory({ ...gs, ...updater(gs) }) });
  },
}));
