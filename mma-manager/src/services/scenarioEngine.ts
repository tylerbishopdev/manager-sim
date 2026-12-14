import type {
  ScenarioEffect,
  ScenarioTemplate,
  ScenarioTrigger,
} from '../types/admin';
import type {
  DialogMessage,
  FightOutcome,
  GameScreen,
  GameState,
  SponsorDeal,
} from '../types/gameplay';
import { getGameSettings } from './contentResolver';

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getLatestStreak(
  history: FightOutcome[],
  fighterIds: Set<string>,
  mode: 'win' | 'loss',
): number {
  let streak = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i];
    const won = fighterIds.has(h.winnerId);
    const lost = fighterIds.has(h.loserId);
    if (mode === 'win' && won) streak++;
    else if (mode === 'loss' && lost) streak++;
    else break;
  }
  return streak;
}

// ── Trigger Evaluation ──────────────────────────────────

export function evaluateTrigger(
  trigger: ScenarioTrigger | undefined,
  state: GameState,
  newDay: number,
): boolean {
  if (!trigger || trigger.type === 'random' || trigger.type === 'always') {
    return true;
  }
  const val = Number(trigger.value ?? 0);
  const myFighterIds = new Set(state.fighters.map((f) => f.id));

  switch (trigger.type) {
    case 'fighter_count':
      return state.fighters.length >= val;
    case 'money_above':
      return state.money >= val;
    case 'money_below':
      return state.money <= val;
    case 'reputation_above':
      return state.gym.reputation >= val;
    case 'reputation_below':
      return state.gym.reputation <= val;
    case 'day_of_week':
      return ((newDay - 1) % 7) + 1 === (val || 1);
    case 'gym_level':
      return state.gym.level >= val;
    case 'win_streak':
      return getLatestStreak(state.fightHistory, myFighterIds, 'win') >= Math.max(1, val);
    case 'loss_streak':
      return getLatestStreak(state.fightHistory, myFighterIds, 'loss') >= Math.max(1, val);
    default:
      return true;
  }
}

// ── Daily / Weekly Scenario Selection ───────────────────

export function selectScenarioForDay(
  pool: ScenarioTemplate[],
  state: GameState,
  newDay: number,
  isWeekly: boolean,
): ScenarioTemplate | null {
  if (state.fighters.length === 0 || pool.length === 0) return null;

  const history = state.scenarioHistory ?? {};
  const eligible = pool.filter((s) => {
    if (s.minDay > newDay) return false;
    if (s.maxDay > 0 && newDay > s.maxDay) return false;
    if (!s.repeatable && history[s.id]) return false;
    if (
      s.cooldownDays > 0 &&
      history[s.id] !== undefined &&
      newDay - history[s.id] < s.cooldownDays
    ) {
      return false;
    }
    return evaluateTrigger(s.triggerCondition, state, newDay);
  });

  if (eligible.length === 0) return null;

  // Always-trigger scenarios fire deterministically
  const mandatory = eligible.filter((s) => s.triggerCondition?.type === 'always');
  if (mandatory.length > 0) {
    return pick(mandatory);
  }

  // Boost early-game liveliness (Days 2-6) so the world feels active right away
  const settings = getGameSettings();
  const baseChance = isWeekly
    ? Math.max(settings.eventChanceWeekly, 45)
    : newDay <= 6
      ? Math.max(settings.eventChanceDaily, 45)
      : Math.max(settings.eventChanceDaily, 24);

  if (Math.random() * 100 >= baseChance) {
    return null;
  }

  // Weighted selection using scenario.probability
  const totalWeight = eligible.reduce((sum, s) => sum + Math.max(1, s.probability || 10), 0);
  let roll = Math.random() * totalWeight;
  for (const s of eligible) {
    roll -= Math.max(1, s.probability || 10);
    if (roll <= 0) return s;
  }
  return eligible[eligible.length - 1];
}

// ── Build Interactive Dialog From Scenario ──────────────

export function buildScenarioDialog(
  scenario: ScenarioTemplate,
  state: GameState,
  managerName: string,
): DialogMessage {
  const targetFighter = state.fighters.length > 0 ? pick(state.fighters) : null;
  const replaceTokens = (txt: string) =>
    txt
      .replace(/\{fighterName\}/g, targetFighter?.name ?? 'your fighter')
      .replace(/\{playerName\}/g, managerName || 'Boss');

  const choices =
    scenario.choices && scenario.choices.length > 0
      ? scenario.choices.map((c) => ({
          label: replaceTokens(c.label),
          action: 'scenario_choice',
          effects: c.effects,
          targetFighterId: targetFighter?.id,
          followUpText: c.followUpText ? replaceTokens(c.followUpText) : undefined,
          followUpSpeaker: scenario.speaker || scenario.name || 'EVENT',
        }))
      : [{ label: 'Got it', action: 'dismiss' }];

  return {
    speaker: scenario.speaker || scenario.name || 'EVENT',
    text: replaceTokens(scenario.text),
    portrait: scenario.imageUrl || undefined,
    choices,
  };
}

// ── Apply Chosen Scenario Effects ───────────────────────

export interface ApplyEffectsResult {
  nextState: Partial<GameState>;
  summaryParts: string[];
  targetScreen?: GameScreen;
  newSponsor?: SponsorDeal;
}

export function applyScenarioEffects(
  effects: ScenarioEffect[],
  state: GameState,
  context: {
    targetFighterId?: string;
    generateSponsor: (gymLevel: number) => SponsorDeal;
  },
): ApplyEffectsResult {
  let money = state.money;
  let totalEarnings = state.totalEarnings;
  let totalSpent = state.totalSpent;
  let gym = { ...state.gym };
  let fighters = state.fighters.map((f) => ({ ...f }));
  let sponsors = [...state.sponsors];
  const summaryParts: string[] = [];
  let targetScreen: GameScreen | undefined;
  let newSponsor: SponsorDeal | undefined;

  const fallbackFighterId =
    context.targetFighterId ?? (fighters.length > 0 ? fighters[0].id : undefined);

  for (const eff of effects) {
    const numVal = Number(eff.value);

    if (eff.type === 'screen' && typeof eff.value === 'string') {
      targetScreen = eff.value as GameScreen;
      continue;
    }

    if (eff.type === 'dismiss') {
      continue;
    }

    if (eff.type === 'money' && !Number.isNaN(numVal) && numVal !== 0) {
      money += numVal;
      if (numVal > 0) {
        totalEarnings += numVal;
        summaryParts.push(`+$${numVal.toLocaleString()}`);
      } else {
        totalSpent += Math.abs(numVal);
        summaryParts.push(`-$${Math.abs(numVal).toLocaleString()}`);
      }
      continue;
    }

    if (eff.type === 'reputation' && !Number.isNaN(numVal) && numVal !== 0) {
      gym = {
        ...gym,
        reputation: Math.max(0, Math.min(100, gym.reputation + numVal)),
      };
      summaryParts.push(`Rep ${numVal > 0 ? '+' : ''}${numVal}`);
      continue;
    }

    if (eff.type === 'add_sponsor') {
      if (sponsors.length < 3) {
        newSponsor = context.generateSponsor(gym.level);
        sponsors.push(newSponsor);
        summaryParts.push(`Sponsor: ${newSponsor.name} ($${newSponsor.weeklyPayment}/wk)`);
      } else {
        // Max sponsors already -> convert into a signing cash bonus
        const bonus = 500;
        money += bonus;
        totalEarnings += bonus;
        summaryParts.push(`Sponsor Cap Bonus +$${bonus}`);
      }
      continue;
    }

    // Fighter-targeted effects (also allow 'player' morale to lift all fighters gently)
    const applyToAll =
      eff.target === 'all_fighters' ||
      (eff.target === 'player' && (eff.type === 'morale' || eff.type === 'health' || eff.type === 'fame'));

    const targetIds = applyToAll
      ? fighters.map((f) => f.id)
      : fallbackFighterId
        ? [fallbackFighterId]
        : [];

    if (targetIds.length > 0 && !Number.isNaN(numVal)) {
      let touched = false;
      fighters = fighters.map((f) => {
        if (!targetIds.includes(f.id)) return f;
        touched = true;
        const updated = { ...f };
        if (eff.type === 'morale') {
          updated.morale = Math.max(0, Math.min(100, f.morale + numVal));
        } else if (eff.type === 'health') {
          updated.health = Math.max(10, Math.min(100, f.health + numVal));
        } else if (eff.type === 'fame') {
          updated.fame = Math.max(0, Math.min(100, f.fame + numVal));
        } else if (eff.type === 'injury_days' && numVal > 0) {
          updated.injuryDaysLeft = Math.max(f.injuryDaysLeft, numVal);
          updated.injury = numVal >= 10 ? 'major' : 'minor';
        }
        return updated;
      });

      if (touched) {
        if (eff.type === 'morale' && numVal !== 0) {
          summaryParts.push(`Morale ${numVal > 0 ? '+' : ''}${numVal}`);
        } else if (eff.type === 'health' && numVal !== 0) {
          summaryParts.push(`HP ${numVal > 0 ? '+' : ''}${numVal}`);
        } else if (eff.type === 'fame' && numVal !== 0) {
          summaryParts.push(`Fame ${numVal > 0 ? '+' : ''}${numVal}`);
        } else if (eff.type === 'injury_days' && numVal > 0) {
          summaryParts.push(`Injured (${numVal}d)`);
        }
      }
    }
  }

  return {
    nextState: {
      money,
      totalEarnings,
      totalSpent,
      gym,
      fighters,
      sponsors,
    },
    summaryParts,
    targetScreen,
    newSponsor,
  };
}
