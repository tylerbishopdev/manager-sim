import { useState, useEffect } from 'react';
import type { ManagerCharacter } from '../../types';
import type { GameState, PhoneCallId } from '../../types/gameplay';
import {
  PHONE_CALLS,
  formatStoryText,
  type PhoneCallOption,
} from '../../data/storyline';

export type CallPhase = 'ringing' | 'connected' | 'reply' | 'ended';

interface PhoneScreenCallProps {
  callId: PhoneCallId;
  phase: CallPhase;
  elapsed: number;
  declineCount: number;
  declineNote: string | null;
  onAnswer: () => void;
  onDecline: () => void;
}

function formatTimer(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Renders directly INSIDE the Hub smartphone screen (.phone-content).
 * Handles the tactile ringing / live-call caller ID screen.
 */
export function PhoneCallScreen({
  callId,
  phase,
  elapsed,
  declineCount,
  declineNote,
  onAnswer,
  onDecline,
}: PhoneScreenCallProps) {
  const script = PHONE_CALLS[callId];
  if (!script) return null;

  return (
    <div className={`phone-call-screen phone-call-screen--${phase}`}>
      <div className="phone-call-topbar">
        <span className={`phone-call-dot phone-call-dot--${phase}`} />
        <span>
          {phase === 'ringing'
            ? 'INCOMING CALL'
            : phase === 'ended'
              ? `ENDED ${formatTimer(elapsed)}`
              : `ON CALL ${formatTimer(elapsed)}`}
        </span>
      </div>

      <div className={`phone-call-avatar-wrap${phase === 'ringing' ? ' phone-call-avatar-wrap--ring' : ''}`}>
        <img
          src={script.portrait}
          alt={script.callerName}
          className="phone-call-avatar"
          draggable={false}
        />
      </div>

      <div className="phone-call-name">{script.callerName}</div>
      <div className="phone-call-sub">{script.callerSubtitle}</div>

      {phase === 'ringing' && (
        <>
          {declineNote && (
            <div className="phone-call-quip">{declineNote}</div>
          )}
          <div className="phone-call-actions">
            <button
              type="button"
              className="phone-call-btn phone-call-btn--answer"
              onClick={onAnswer}
            >
              <span style={{ fontSize: 13, lineHeight: 1 }}>☎</span>
              <span>ANSWER</span>
            </button>
            <button
              type="button"
              className="phone-call-btn phone-call-btn--decline"
              onClick={onDecline}
              title={declineCount > 0 ? 'Really?' : 'Decline call'}
            >
              <span style={{ fontSize: 13, lineHeight: 1 }}>✕</span>
              <span>DECLINE</span>
            </button>
          </div>
        </>
      )}

      {(phase === 'connected' || phase === 'reply') && (
        <div className="phone-call-eq" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
      )}

      {phase === 'ended' && (
        <div className="phone-call-ended-tag">*CLICK*</div>
      )}
    </div>
  );
}

interface PhoneCallDialogueModalProps {
  callId: PhoneCallId;
  phase: CallPhase;
  elapsed: number;
  beatIdx: number;
  chosenOption: PhoneCallOption | null;
  manager: ManagerCharacter;
  gameState: GameState;
  onNextBeat: () => void;
  onChooseOption: (opt: PhoneCallOption) => void;
  onFinish: () => void;
}

/**
 * High-readability live call transcript & response dialog displayed while connected/ended.
 */
export function PhoneCallDialogueModal({
  callId,
  phase,
  elapsed,
  beatIdx,
  chosenOption,
  manager,
  gameState,
  onNextBeat,
  onChooseOption,
  onFinish,
}: PhoneCallDialogueModalProps) {
  const script = PHONE_CALLS[callId];
  if (!script || phase === 'ringing') return null;

  const beat = script.beats[Math.min(beatIdx, script.beats.length - 1)];
  const isReplyOrEnded = phase === 'reply' || phase === 'ended';

  const rawText = isReplyOrEnded
    ? (chosenOption?.replyLine ?? '*CLICK*')
    : beat.text;
  const displayText = formatStoryText(rawText, gameState, manager.name);

  return (
    <div className="call-modal-backdrop">
      <div className="call-modal-card animate-slideUp">
        {/* Call status strip */}
        <div className="call-modal-header">
          <div className="call-modal-status">
            <span className={`phone-call-dot phone-call-dot--${phase}`} />
            <span>
              {phase === 'ended'
                ? `CALL ENDED · ${formatTimer(elapsed)}`
                : `LIVE CALL · ${script.callerName} · ${formatTimer(elapsed)}`}
            </span>
          </div>
          <div className="call-modal-step">
            {isReplyOrEnded
              ? 'HANG UP'
              : `${beatIdx + 1} / ${script.beats.length}`}
          </div>
        </div>

        {/* Portrait + Transcript */}
        <div className="call-modal-body">
          <div className="call-modal-portrait-frame">
            <img
              src={script.portrait}
              alt={script.callerName}
              className="call-modal-portrait"
              draggable={false}
            />
          </div>
          <div className="call-modal-text-col">
            <div className="call-modal-speaker">{script.callerName}</div>
            <div className="call-modal-text">{displayText}</div>
          </div>
        </div>

        {/* Controls */}
        <div className="call-modal-controls">
          {phase === 'connected' && beat.options && beat.options.length > 0 ? (
            <div className="call-modal-choices">
              {beat.options.map((opt) => (
                <button
                  key={opt.flagValue}
                  type="button"
                  className="dialog-choice call-modal-choice-btn"
                  onClick={() => onChooseOption(opt)}
                >
                  ▸ {opt.label}
                </button>
              ))}
            </div>
          ) : phase === 'connected' ? (
            <button
              type="button"
              className="btn-gold call-modal-next-btn"
              onClick={onNextBeat}
            >
              NEXT ▶
            </button>
          ) : (
            <button
              type="button"
              className="btn-gold call-modal-next-btn"
              onClick={onFinish}
            >
              PULL YOURSELF TOGETHER ▶
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Custom hook encapsulating the full call state machine so HubScreen can coordinate
 * both the smartphone display and the transcript modal seamlessly.
 */
export function usePhoneCallController(
  callId: PhoneCallId | null,
  onComplete: (callId: PhoneCallId, flagValue?: string) => void,
) {
  const [phase, setPhase] = useState<CallPhase>('ringing');
  const [beatIdx, setBeatIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [declineCount, setDeclineCount] = useState(0);
  const [declineNote, setDeclineNote] = useState<string | null>(null);
  const [chosenOption, setChosenOption] = useState<PhoneCallOption | null>(null);

  // Reset whenever a new callId becomes active
  useEffect(() => {
    setPhase('ringing');
    setBeatIdx(0);
    setElapsed(0);
    setDeclineCount(0);
    setDeclineNote(null);
    setChosenOption(null);
  }, [callId]);

  // Live ticking timer while connected
  useEffect(() => {
    if (phase !== 'connected' && phase !== 'reply') return;
    const id = window.setInterval(() => setElapsed((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const handleAnswer = () => {
    setPhase('connected');
    setBeatIdx(0);
    setElapsed(1);
  };

  const handleDecline = () => {
    if (!callId) return;
    const script = PHONE_CALLS[callId];
    const nextCount = declineCount + 1;
    setDeclineCount(nextCount);
    if (nextCount >= 2) {
      setDeclineNote('Auto-answering before she kicks the door down...');
      window.setTimeout(() => {
        setPhase('connected');
        setBeatIdx(0);
        setElapsed(1);
      }, 650);
    } else {
      setDeclineNote(script?.declineQuip ?? 'Better pick up!');
    }
  };

  const handleNextBeat = () => {
    if (!callId) return;
    const script = PHONE_CALLS[callId];
    if (!script) return;
    if (beatIdx + 1 < script.beats.length) {
      setBeatIdx((i) => i + 1);
    } else {
      setPhase('ended');
    }
  };

  const handleChooseOption = (opt: PhoneCallOption) => {
    setChosenOption(opt);
    setPhase('ended');
  };

  const handleFinish = () => {
    if (!callId) return;
    onComplete(callId, chosenOption?.flagValue);
  };

  return {
    phase,
    beatIdx,
    elapsed,
    declineCount,
    declineNote,
    chosenOption,
    handleAnswer,
    handleDecline,
    handleNextBeat,
    handleChooseOption,
    handleFinish,
  };
}
