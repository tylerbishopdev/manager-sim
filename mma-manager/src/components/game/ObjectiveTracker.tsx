import { useGameStore } from '../../store/gameStore';
import {
  STORY_CHAPTERS,
  formatStoryText,
  getMissionById,
} from '../../data/storyline';

export default function ObjectiveTracker() {
  const { gameState, manager, toggleMissionBanner, pushDialog } = useGameStore();
  if (!gameState || !manager) return null;

  const mission = getMissionById(gameState.story.activeMissionId);
  if (!mission) return null;

  const chapterLabel = STORY_CHAPTERS[mission.chapter] ?? `CH ${mission.chapter}`;
  const collapsed = gameState.story.bannerCollapsed;

  const showHint = () => {
    pushDialog({
      speaker: 'MISSION GUIDE',
      text: `${mission.title}\n\n${formatStoryText(mission.hint, gameState, manager.name)}`,
      portrait: manager.portrait,
      choices: [{ label: 'Got it!', action: 'dismiss' }],
    });
  };

  if (collapsed) {
    return (
      <button
        type="button"
        className="objective-pill"
        onClick={toggleMissionBanner}
        title="Expand current objective"
      >
        <span className="objective-pill-dot" />
        <span>GOAL: {mission.title}</span>
        <span className="objective-chevron">▾</span>
      </button>
    );
  }

  return (
    <div className="objective-tracker">
      <div className="objective-tracker-top">
        <span className="objective-chapter">{chapterLabel}</span>
        <div className="objective-controls">
          <button
            type="button"
            className="objective-icon-btn"
            onClick={showHint}
            title="Show gameplay hint"
          >
            ?
          </button>
          <button
            type="button"
            className="objective-icon-btn"
            onClick={toggleMissionBanner}
            title="Minimize objective"
          >
            ▴
          </button>
        </div>
      </div>
      <div className="objective-title">{mission.title}</div>
      <div className="objective-desc">
        {formatStoryText(mission.objective, gameState, manager.name)}
      </div>
    </div>
  );
}
