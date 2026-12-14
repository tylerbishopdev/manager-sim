import { useEffect, useCallback } from 'react';
import { useGameStore } from '../../store/gameStore';
import { getDialogOverrides, getGameSettings, getGymLevels } from '../../services/contentResolver';
import { resolveSpeakerProfile } from '../../data/npcPortraits';
import { STORY_CHAPTERS, getMissionById } from '../../data/storyline';
import type { DialogChoice } from '../../types/gameplay';

interface DialogBoxProps {
  onOpenBuilder?: () => void;
  onReturnTitle?: () => void;
}

export default function DialogBox({ onOpenBuilder, onReturnTitle }: DialogBoxProps) {
  const {
    gameState,
    manager,
    popDialog,
    setScreen,
    pushDialog,
    upgradeGym,
    hireStaff,
    trainFighter,
    restFighter,
    runStreetHustle,
    resolveScenarioChoice,
    saveGame,
  } = useGameStore();

  const msg = gameState && gameState.dialogQueue.length > 0 ? gameState.dialogQueue[0] : null;

  const handleChoice = useCallback(
    (choice: DialogChoice) => {
      const action = choice.action;
      popDialog();

      // ── 1. Structured Scenario Choice Effects (works for all 22+ builtins & Game Builder scenarios) ──
      if (
        action === 'scenario_choice' ||
        (choice.effects && choice.effects.length > 0) ||
        choice.followUpText ||
        choice.storyFlag
      ) {
        resolveScenarioChoice(choice);
        return;
      }

      // ── 2. Check admin dialog overrides ──
      const overrides = getDialogOverrides();
      if (overrides[action]) {
        const d = overrides[action];
        const textVariants = d.textVariants ?? [];
        if (textVariants.length > 0) {
          const text = textVariants[Math.floor(Math.random() * textVariants.length)].replace(
            /\{playerName\}/g,
            manager?.name ?? 'Boss',
          );
          pushDialog({
            speaker: d.speaker,
            text,
            choices: d.choices?.map((c) => ({
              label: c.label,
              action: c.action ?? 'dismiss',
            })),
          });
          return;
        }
      }

      // ── 3. Screen navigation ──
      if (action.startsWith('screen:')) {
        const target = action.replace('screen:', '');
        setScreen(target as any);
        return;
      }

      // ── 4. Parameterized Fighter Training Picker ──
      if (action.startsWith('select_train_fighter:')) {
        const fighterId = action.replace('select_train_fighter:', '');
        const gs = useGameStore.getState().gameState;
        const fighter = gs?.fighters.find((f) => f.id === fighterId);
        if (!gs || !fighter) return;
        const cost = getGameSettings().trainingCost;
        pushDialog({
          speaker: 'TRAINER',
          text: `${fighter.name} (${fighter.health}% HP, ${fighter.morale}% Morale)\nAP: ${gs.actionPoints}/${gs.maxActionPoints} • Session: $${cost} & 1 AP`,
          choices: [
            {
              label: `Striking (${fighter.stats.striking}/10)`,
              action: `train:${fighter.id}:striking`,
            },
            {
              label: `Grappling (${fighter.stats.grappling}/10)`,
              action: `train:${fighter.id}:grappling`,
            },
            {
              label: `Conditioning (${fighter.stats.conditioning}/10)`,
              action: `train:${fighter.id}:conditioning`,
            },
            {
              label: `Ice Bath & Rest ($100 • +22 HP)`,
              action: `rest:${fighter.id}`,
            },
            { label: 'Back', action: 'dismiss' },
          ],
        });
        return;
      }

      // ── 5. Parameterized Training Execution ──
      if (action.startsWith('train:')) {
        const [, fighterId, stat] = action.split(':') as [
          string,
          string,
          'striking' | 'grappling' | 'conditioning',
        ];
        const res = trainFighter(fighterId, stat);
        const gs = useGameStore.getState().gameState;
        const canTrainMore = Boolean(gs && gs.actionPoints > 0 && gs.money >= res.cost && res.ok);
        pushDialog({
          speaker: 'TRAINER',
          text: res.message,
          choices: canTrainMore
            ? [
                { label: `Train ${stat} again (1 AP)`, action },
                { label: 'Pick another stat', action: `select_train_fighter:${fighterId}` },
                { label: 'Done', action: 'dismiss' },
              ]
            : [{ label: 'Got it', action: 'dismiss' }],
        });
        return;
      }

      // ── 6. Parameterized Fighter Rest ──
      if (action.startsWith('rest:')) {
        const fighterId = action.replace('rest:', '');
        const res = restFighter(fighterId);
        pushDialog({
          speaker: 'TRAINER',
          text: res.message,
          choices: [{ label: 'Nice', action: 'dismiss' }],
        });
        return;
      }

      // ── 7. Street Hustles (VISIT app) ──
      if (action.startsWith('hustle:')) {
        const hustleId = action.replace('hustle:', '');
        const resultDialog = runStreetHustle(hustleId);
        pushDialog({
          ...resultDialog,
          choices: [{ label: 'Back to Office', action: 'dismiss' }],
        });
        return;
      }

      // ── 8. Legacy & Core Actions ──
      switch (action) {
        case 'dismiss':
        case 'close':
          break;

        case 'open_roster':
          setScreen('roster');
          break;
        case 'open_finance':
          setScreen('finance');
          break;
        case 'open_scout':
          setScreen('scout');
          break;
        case 'open_calendar':
          setScreen('contract');
          break;
        case 'start_fight':
          setScreen('prefight');
          break;

        case 'open_builder':
          if (onOpenBuilder) onOpenBuilder();
          break;

        case 'return_to_title':
          if (onReturnTitle) onReturnTitle();
          break;

        case 'story_recap': {
          const gs = useGameStore.getState().gameState;
          if (!gs) break;
          const mission = getMissionById(gs.story.activeMissionId);
          const chName = STORY_CHAPTERS[gs.story.chapter] ?? `CH ${gs.story.chapter}`;
          pushDialog({
            speaker: 'MISSION GUIDE',
            portrait: manager?.portrait,
            text: mission
              ? `${chName}\nCURRENT GOAL: ${mission.title}\n\n${mission.objective}\n\nTIP: ${mission.hint}`
              : `${chName}\nYou've conquered every major career milestone! Keep building your MMA dynasty.`,
            choices: [{ label: 'Onward!', action: 'dismiss' }],
          });
          break;
        }

        case 'advance_day': {
          useGameStore.getState().advanceDay();
          break;
        }

        case 'save_game': {
          const ok = saveGame();
          pushDialog({
            speaker: 'SYSTEM',
            text: ok
              ? 'Game saved! You can resume anytime using CONTINUE on the Title Screen.'
              : 'Save failed — browser storage may be full.',
          });
          break;
        }

        // Legacy training actions (for backwards compatibility with custom admin dialogs)
        case 'train_striking':
        case 'train_grappling':
        case 'train_conditioning': {
          const stat = action.replace('train_', '') as 'striking' | 'grappling' | 'conditioning';
          const gs = useGameStore.getState().gameState;
          if (!gs || gs.fighters.length === 0) break;
          const res = trainFighter(gs.fighters[0].id, stat);
          pushDialog({
            speaker: 'TRAINER',
            text: res.message,
            choices:
              res.ok && (useGameStore.getState().gameState?.actionPoints ?? 0) > 0
                ? [
                    { label: 'Train again', action },
                    { label: 'Done', action: 'dismiss' },
                  ]
                : undefined,
          });
          break;
        }

        case 'upgrade_gym': {
          const success = upgradeGym();
          const gs = useGameStore.getState().gameState;
          if (success && gs) {
            const levelDef = getGymLevels().find((g) => g.level === gs.gym.level);
            pushDialog({
              speaker: 'CONTRACTOR',
              text: `Gym upgraded to "${levelDef?.name ?? `Level ${gs.gym.level}`}"!\nRoster Cap: ${gs.gym.maxFighters} • Equipment: ${gs.gym.equipment}% • Rep +8!\nTime to build a real powerhouse.`,
            });
          } else {
            pushDialog({
              speaker: 'CONTRACTOR',
              text: "Can't upgrade right now. Either you're already maxed out or need more cash in the bank.",
            });
          }
          break;
        }

        case 'hire_trainer':
        case 'hire_cutman':
        case 'hire_nutritionist':
        case 'hire_scout': {
          const role = action.replace('hire_', '') as
            | 'trainer'
            | 'cutman'
            | 'nutritionist'
            | 'scout';
          const success = hireStaff(role);
          if (success) {
            const msgs: Record<string, string> = {
              trainer:
                'Head Trainer hired! Higher training success & bigger stat gains every session. ($400/wk)',
              cutman:
                'Veteran Cutman hired! Cuts fight injury risk in half and speeds recovery. ($250/wk)',
              nutritionist:
                'Sports Nutritionist hired! Fighters heal twice as fast daily & get bonus conditioning gains. ($300/wk)',
              scout:
                'Pro Talent Scout hired! Unlocks higher-tier prospects, extra candidates, and 50% cheaper scouting. ($350/wk)',
            };
            pushDialog({ speaker: 'TRAINER', text: msgs[role] ?? 'Staff member hired!' });
          } else {
            pushDialog({
              speaker: 'FRONT DESK',
              text: "Can't hire right now — either already on staff or insufficient funds.",
            });
          }
          break;
        }

        default:
          if (action !== '') {
            console.warn('Unhandled dialog action:', action);
          }
      }
    },
    [
      popDialog,
      resolveScenarioChoice,
      manager,
      pushDialog,
      setScreen,
      trainFighter,
      restFighter,
      runStreetHustle,
      onOpenBuilder,
      onReturnTitle,
      saveGame,
      upgradeGym,
      hireStaff,
    ],
  );

  // Auto-dismiss simple messages with Enter/Space
  useEffect(() => {
    if (!msg || (msg.choices && msg.choices.length > 0)) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        popDialog();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [msg, popDialog]);

  if (!msg) return null;

  const hasChoices = Boolean(msg.choices && msg.choices.length > 0);
  const profile = resolveSpeakerProfile(msg.speaker, msg.portrait, manager?.portrait);

  return (
    <div
      className="dialog-overlay"
      onClick={!hasChoices ? () => popDialog() : undefined}
    >
      <div
        className="dialog-box"
        style={{
          borderColor: profile.accentColor,
          cursor: !hasChoices ? 'pointer' : 'default',
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (!hasChoices) popDialog();
        }}
      >
        <div className="dialog-layout">
          {/* Speaker portrait / icon badge */}
          <div
            className="dialog-portrait-wrap"
            style={{ borderColor: profile.accentColor }}
          >
            {profile.portrait ? (
              <img
                src={profile.portrait}
                alt={msg.speaker}
                className="dialog-portrait-img"
                draggable={false}
              />
            ) : (
              <span
                className="dialog-portrait-glyph"
                style={{ color: profile.accentColor }}
              >
                {profile.badgeIcon}
              </span>
            )}
          </div>

          <div className="dialog-main">
            {/* Speaker */}
            {msg.speaker && (
              <div
                className="dialog-speaker"
                style={{ color: profile.accentColor }}
              >
                {msg.speaker}
              </div>
            )}

            {/* Text */}
            <div className="dialog-text">{msg.text}</div>

            {/* Choices */}
            {msg.choices && msg.choices.length > 0 && (
              <div className="dialog-choices">
                {msg.choices.map((choice, i) => (
                  <button
                    key={i}
                    className="dialog-choice"
                    onClick={() => handleChoice(choice)}
                  >
                    ▸ {choice.label}
                  </button>
                ))}
              </div>
            )}

            {/* Dismiss hint */}
            {(!msg.choices || msg.choices.length === 0) && (
              <div className="dialog-dismiss">TAP OR PRESS ENTER</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
