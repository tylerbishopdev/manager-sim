import type {
  GameState,
  PhoneAppId,
  PhoneCallId,
  StoryMissionId,
} from '../types/gameplay';
import { NPC_PORTRAITS } from './npcPortraits';

// ── Phone Call Scripts ──────────────────────────────────

export interface PhoneCallOption {
  label: string;
  replyLine: string;
  flagValue: string;
}

export interface PhoneCallBeat {
  id: string;
  text: string;
  options?: PhoneCallOption[];
}

export interface PhoneCallScript {
  id: PhoneCallId;
  callerName: string;
  callerSubtitle: string;
  portrait: string;
  declineQuip: string;
  beats: PhoneCallBeat[];
  postCallDialog: {
    speaker: string;
    text: string;
    ctaLabel: string;
  };
}

export const PHONE_CALLS: Record<PhoneCallId, PhoneCallScript> = {
  wife_kickoff: {
    id: 'wife_kickoff',
    callerName: 'WIFE',
    callerSubtitle: 'DO NOT IGNORE',
    portrait: NPC_PORTRAITS.wife,
    declineQuip: "She has a spare key to the gym. Pick up before she drives over!",
    beats: [
      {
        id: 'intro',
        text: "Listen to me very carefully, {managerName}. You quit your day job, maxed out our Visa on a garage full of sweaty mats, and signed ONE guy ({fighterName}) who eats like a horse.",
      },
      {
        id: 'ultimatum',
        text: "You better start making some money — real money — or I am going to FIRE YOU. From this 'empire.' From the joint checking account. Everything.",
      },
      {
        id: 'crying',
        text: "...Wait a second. Hold on. Are you CRYING right now?!",
        options: [
          {
            label: "I'm not crying, it's gym chalk!",
            replyLine:
              "Gym chalk doesn't sniffle in stereo, genius. Make Week 1 rent or you're sleeping on the octagon mat. *CLICK*",
            flagValue: 'gym_chalk',
          },
          {
            label: 'My allergies are acting up...',
            replyLine:
              "Yeah, you're allergic to being broke. Book a fight and bring home real cash before Sunday. *CLICK*",
            flagValue: 'allergies',
          },
          {
            label: '*sniffle* No, honey...',
            replyLine:
              "Oh boy. Wipe your face, train your fighter, and pay the bills before I change the locks. *CLICK*",
            flagValue: 'sniffle',
          },
        ],
      },
    ],
    postCallDialog: {
      speaker: 'YOU',
      text: "Okay... pull yourself together. Rent ($500) + fighter salary ($300) hit at the end of Week 1, and she was NOT bluffing.\n\nSTEP 1: Tap TRAIN on your phone to sharpen up {fighterName}. Then hit PROMOTER to book your first paycheck.",
      ctaLabel: "Got it — Let's Work!",
    },
  },

  wife_after_first_win: {
    id: 'wife_after_first_win',
    callerName: 'WIFE',
    callerSubtitle: 'CHECKING IN',
    portrait: NPC_PORTRAITS.wife,
    declineQuip: "You just won a fight — take the victory lap and answer!",
    beats: [
      {
        id: 'win_react',
        text: "Hold everything — I just watched the local stream. {fighterName} actually WON?! And the promoter's check didn't bounce?!",
      },
      {
        id: 'win_warning',
        text: "Okay... maybe you're not completely hopeless. Keep that momentum going — land a real sponsor, fill out your roster, and do NOT spend the purse on another decorative katana.",
      },
      {
        id: 'win_cry',
        text: "...Wait. Are you tearing up AGAIN?",
        options: [
          {
            label: 'Tears of a champion!',
            replyLine:
              "Uh-huh. Keep winning and I might actually renew your husband contract. *CLICK*",
            flagValue: 'win_champ_tears',
          },
          {
            label: "It's post-fight adrenaline!",
            replyLine:
              "You didn't even get punched, Rocky. Get back in the gym and stack that cash. *CLICK*",
            flagValue: 'win_adrenaline',
          },
          {
            label: "I told you we'd make it!",
            replyLine:
              "One win isn't an empire, boss. Now go build a real gym. *CLICK*",
            flagValue: 'win_told_you',
          },
        ],
      },
    ],
    postCallDialog: {
      speaker: 'YOU',
      text: "She didn't fire me! In fact, that sounded almost like pride.\n\nCHAPTER 2 BEGINS: Use VISIT to pitch local sponsors, SCOUT a second fighter, and save up $5,000 to upgrade out of this garage.",
      ctaLabel: 'Build the Empire!',
    },
  },

  wife_after_first_loss: {
    id: 'wife_after_first_loss',
    callerName: 'WIFE',
    callerSubtitle: 'URGENT CALL',
    portrait: NPC_PORTRAITS.wife,
    declineQuip: "Ignoring her after a loss is a bold survival strategy. Pick up!",
    beats: [
      {
        id: 'loss_react',
        text: "I just saw the stream, {managerName}. Did {fighterName} forget they're allowed to block with their hands instead of their forehead?!",
      },
      {
        id: 'loss_warning',
        text: "At least you still collected the show purse. Train harder, scout a tougher fighter, and hustle up a sponsor before I start interviewing replacement husbands.",
      },
      {
        id: 'loss_cry',
        text: "...Seriously, are you crying AGAIN?!",
        options: [
          {
            label: "We're fixing the defense today!",
            replyLine:
              "Good. Hire a trainer or run some hustles — I want a W on the board next bout. *CLICK*",
            flagValue: 'loss_defense',
          },
          {
            label: 'That ref stopped it early!',
            replyLine:
              "Your guy was counting ceiling tiles. Train smarter and bounce back! *CLICK*",
            flagValue: 'loss_ref',
          },
          {
            label: 'Give me one more week!',
            replyLine:
              "Clock's ticking, boss. Show me a win and a sponsor. *CLICK*",
            flagValue: 'loss_week',
          },
        ],
      },
    ],
    postCallDialog: {
      speaker: 'YOU',
      text: "Rough debut — but we're still alive and we collected fight cash.\n\nCHAPTER 2 BEGINS: Rest or train {fighterName}, use VISIT to hustle sponsors & cash, SCOUT backup talent, and book a bounce-back fight!",
      ctaLabel: 'Time for a Comeback!',
    },
  },

  wife_rent_warning: {
    id: 'wife_rent_warning',
    callerName: 'WIFE',
    callerSubtitle: 'BILL REMINDER',
    portrait: NPC_PORTRAITS.wife,
    declineQuip: "Rent's almost due — better pick up!",
    beats: [
      {
        id: 'rent_warn',
        text: "Quick check-in, {managerName}. Bank balance is looking skinny (${money}) and Week 1 bills are right around the corner.",
      },
      {
        id: 'rent_tip',
        text: "Book a fight with the PROMOTER or hit VISIT to hustle up a sponsor — otherwise we're eating dry ramen all month. Are you sniffing again?!",
        options: [
          {
            label: "I'm on it right now!",
            replyLine: "Prove it. Bring home some fight money! *CLICK*",
            flagValue: 'rent_on_it',
          },
          {
            label: 'Ramen builds character!',
            replyLine: "Sleep-on-the-couch builds character too. Go make money! *CLICK*",
            flagValue: 'rent_ramen',
          },
        ],
      },
    ],
    postCallDialog: {
      speaker: 'YOU',
      text: "She's right — check PROMOTER to line up a bout or tap VISIT to run a quick street hustle for cash and sponsors.",
      ctaLabel: 'Back to Hustling',
    },
  },

  wife_first_sponsor: {
    id: 'wife_first_sponsor',
    callerName: 'WIFE',
    callerSubtitle: 'GOOD NEWS?',
    portrait: NPC_PORTRAITS.wife,
    declineQuip: "Wait — she actually sounds happy for once. Pick up!",
    beats: [
      {
        id: 'sponsor_react',
        text: "Okay, I just saw a weekly sponsor deposit hit our account! Look at you acting like a real sports executive.",
      },
      {
        id: 'sponsor_closer',
        text: "Keep stacking sponsors and get one of your fighters into the Top 15 rankings. Don't cry, just keep cashing checks.",
        options: [
          {
            label: "We're just getting started!",
            replyLine: "That's the energy I want. Bring home a belt, boss! *CLICK*",
            flagValue: 'sponsor_started',
          },
          {
            label: 'So I am NOT fired?',
            replyLine: "You're off probation. Don't push your luck! *CLICK*",
            flagValue: 'sponsor_not_fired',
          },
        ],
      },
    ],
    postCallDialog: {
      speaker: 'YOU',
      text: "Off probation! Weekly sponsor cash will soften rent and salaries while we grow the roster and upgrade the gym.",
      ctaLabel: 'Keep Climbing',
    },
  },
};

export function formatStoryText(
  text: string,
  state: GameState,
  managerName: string,
): string {
  const starterName = state.fighters[0]?.name ?? 'your fighter';
  const daysToRent = Math.max(1, 7 - ((state.day - 1) % 7));
  return text
    .replace(/\{managerName\}/g, managerName)
    .replace(/\{playerName\}/g, managerName)
    .replace(/\{fighterName\}/g, starterName)
    .replace(/\{money\}/g, state.money.toLocaleString())
    .replace(/\{daysToRent\}/g, String(daysToRent));
}

// ── Chapters & Guided Story Missions ────────────────────

export const STORY_CHAPTERS: Record<number, string> = {
  1: "CH 1: DON'T GET FIRED",
  2: 'CH 2: BUILDING THE EMPIRE',
  3: 'CH 3: TITLE HUNT',
};

export interface StoryMissionDef {
  id: StoryMissionId;
  chapter: number;
  title: string;
  objective: string;
  hint: string;
  highlightApps: (state: GameState) => PhoneAppId[];
  isComplete: (state: GameState) => boolean;
  nextMissionId: StoryMissionId | null;
}

export const STORY_MISSIONS: StoryMissionDef[] = [
  {
    id: 'answer_wife_call',
    chapter: 1,
    title: 'ANSWER THE PHONE',
    objective: "Your wife is calling. Pick up before she drives to the gym.",
    hint: "Tap the green ANSWER button on your smartphone. She's got some very clear financial expectations for you.",
    highlightApps: () => [],
    isComplete: (s) => Boolean(s.story.flags.wife_kickoff_done),
    nextMissionId: 'first_training',
  },
  {
    id: 'first_training',
    chapter: 1,
    title: 'SHARPEN YOUR FIGHTER',
    objective: 'Tap TRAIN on your phone and run your first training session.',
    hint: "Training costs 1 AP (Action Point) and $200. It boosts your fighter's Striking, Grappling, or Conditioning before they step in the cage.",
    highlightApps: () => ['train'],
    isComplete: (s) => Number(s.story.flags.trainings_completed ?? 0) >= 1,
    nextMissionId: 'book_first_fight',
  },
  {
    id: 'book_first_fight',
    chapter: 1,
    title: 'BOOK YOUR FIRST FIGHT',
    objective: 'Tap PROMOTER and sign a bout contract to start earning cash.',
    hint: "Fights are how you make real money! Pick your fighter and choose an affordable early venue so you've got a payday on the calendar.",
    highlightApps: () => ['promoter'],
    isComplete: (s) => s.schedule.length > 0 || s.fightHistory.length > 0,
    nextMissionId: 'early_hustle_or_scout',
  },
  {
    id: 'early_hustle_or_scout',
    chapter: 1,
    title: 'WORK THE CITY',
    objective: 'Tap VISIT to run a Street Hustle, or SCOUT to browse talent.',
    hint: "Don't just sit around waiting for fight night! VISIT gives you Day-1 hustles (flyers, sponsor pitches, podcasts, sparring), and SCOUT lets you sign a 2nd fighter.",
    highlightApps: () => ['visit', 'scout'],
    isComplete: (s) =>
      Boolean(s.story.flags.hustle_completed) ||
      Boolean(s.story.flags.scout_visited) ||
      s.fighters.length >= 2 ||
      s.fightHistory.length > 0,
    nextMissionId: 'win_first_fight',
  },
  {
    id: 'win_first_fight',
    chapter: 1,
    title: 'FIGHT NIGHT DEBUT',
    objective: 'Advance days (>FORWARD) until fight day, then tap FIGHTS!',
    hint: "Use your remaining daily AP on TRAIN or VISIT, then tap >FORWARD to advance to the next day (AP refills to 3 each morning). On Fight Day, tap FIGHTS!",
    highlightApps: (s) => {
      const hasFightToday = s.schedule.some((f) => f.day <= s.day);
      if (hasFightToday) return ['fights'];
      if (s.schedule.length === 0) return ['promoter'];
      return ['forward'];
    },
    isComplete: (s) => s.fightHistory.length >= 1,
    nextMissionId: 'wife_checkin_call',
  },
  {
    id: 'wife_checkin_call',
    chapter: 1,
    title: 'REPORT TO THE WIFE',
    objective: 'Answer your phone — your wife watched the fight stream.',
    hint: "Pick up her post-fight check-in call on your smartphone to unlock Chapter 2.",
    highlightApps: () => [],
    isComplete: (s) =>
      Boolean(s.story.flags.wife_first_fight_done) ||
      s.story.callHistory.includes('wife_after_first_win') ||
      s.story.callHistory.includes('wife_after_first_loss'),
    nextMissionId: 'land_first_sponsor',
  },
  {
    id: 'land_first_sponsor',
    chapter: 2,
    title: 'LAND A SPONSOR',
    objective: 'Tap VISIT -> Pitch Local Sponsors to secure weekly cash.',
    hint: "Sponsors pay you every week AND give bonus cash on fight nights. Your manager's Charisma boosts pitch success!",
    highlightApps: () => ['visit'],
    isComplete: (s) => s.sponsors.length >= 1,
    nextMissionId: 'sign_second_fighter',
  },
  {
    id: 'sign_second_fighter',
    chapter: 2,
    title: 'EXPAND THE ROSTER',
    objective: 'Tap SCOUT and sign a 2nd fighter to double your fight income.',
    hint: "Your Garage Gym holds 2 fighters. Having a second fighter lets you book fights back-to-back while the other recovers.",
    highlightApps: () => ['scout'],
    isComplete: (s) => s.fighters.length >= 2,
    nextMissionId: 'upgrade_gym_lvl2',
  },
  {
    id: 'upgrade_gym_lvl2',
    chapter: 2,
    title: 'OUT OF THE GARAGE',
    objective: 'Save $5,000 and upgrade to the Strip Mall Gym in GYM.',
    hint: "Upgrading your gym expands your roster cap to 4 fighters, boosts equipment quality, and raises training success!",
    highlightApps: (s) => (s.money >= 5000 ? ['gym'] : ['promoter', 'visit']),
    isComplete: (s) => s.gym.level >= 2,
    nextMissionId: 'get_ranked_fighter',
  },
  {
    id: 'get_ranked_fighter',
    chapter: 3,
    title: 'BREAK THE TOP 15',
    objective: 'Win bouts to get one of your fighters officially Ranked.',
    hint: "Winning fights at higher-prestige venues moves your fighter into the Top 15 rankings and unlocks bigger purses!",
    highlightApps: (s) =>
      s.schedule.some((f) => f.day <= s.day) ? ['fights'] : ['promoter', 'train'],
    isComplete: (s) => s.fighters.some((f) => f.ranking !== null && f.ranking <= 15),
    nextMissionId: 'title_contender',
  },
  {
    id: 'title_contender',
    chapter: 3,
    title: 'CAPTURE THE GOLD',
    objective: 'Climb to #1 Contender and win a championship bout!',
    hint: "Hire top staff in GYM, keep winning high-prestige fights, and watch your fighter climb to #1 for the title shot.",
    highlightApps: (s) =>
      s.schedule.some((f) => f.day <= s.day) ? ['fights'] : ['promoter', 'gym'],
    isComplete: (s) => s.championsWon >= 1 || s.fighters.some((f) => f.titleHolder),
    nextMissionId: null,
  },
];

export function getMissionById(id: StoryMissionId | null): StoryMissionDef | null {
  if (!id) return null;
  return STORY_MISSIONS.find((m) => m.id === id) ?? null;
}

/**
 * Pure progression evaluator: advances past any already-completed missions
 * (so players who jump ahead organically never get stuck on an old objective).
 */
export function evaluateStoryState(state: GameState): {
  activeMissionId: StoryMissionId | null;
  completedMissions: StoryMissionId[];
  chapter: number;
} {
  const completed = new Set<StoryMissionId>(state.story.completedMissions);
  let currentId: StoryMissionId | null = state.story.activeMissionId;

  // Guard against loops (max length of STORY_MISSIONS)
  for (let i = 0; i < STORY_MISSIONS.length; i++) {
    if (!currentId) break;
    const def = getMissionById(currentId);
    if (!def) {
      currentId = null;
      break;
    }
    if (def.isComplete(state)) {
      completed.add(def.id);
      currentId = def.nextMissionId;
    } else {
      break;
    }
  }

  const currentDef = getMissionById(currentId);
  const chapter = currentDef ? currentDef.chapter : 3;

  return {
    activeMissionId: currentId,
    completedMissions: Array.from(completed),
    chapter,
  };
}

export function getHighlightedApps(state: GameState): Set<PhoneAppId> {
  if (state.story.activePhoneCall) return new Set();
  const def = getMissionById(state.story.activeMissionId);
  if (!def) return new Set();
  return new Set(def.highlightApps(state));
}
