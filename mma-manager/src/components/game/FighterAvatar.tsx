import type { Fighter } from '../../types/gameplay';

interface FighterAvatarProps {
  fighter: Pick<Fighter, 'avatarSeed' | 'weightClass' | 'personality' | 'injury' | 'titleHolder'>;
  size?: number;
  cornerColor?: string;
  facing?: 'right' | 'left';
  hitFlash?: boolean;
}

function seededNext(seed: number): [number, number] {
  const next = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return [next, next / 4294967296];
}

function pickSeeded<T>(seed: number, arr: readonly T[]): [number, T] {
  const [next, r] = seededNext(seed);
  return [next, arr[Math.floor(r * arr.length)]];
}

const SKIN_PALETTES = [
  { base: '#f5cfa8', shade: '#d49d72', highlight: '#ffe4c7' },
  { base: '#e0a97c', shade: '#b57b50', highlight: '#f2c39b' },
  { base: '#c48554', shade: '#965d34', highlight: '#d99e6e' },
  { base: '#8f5836', shade: '#663a1f', highlight: '#a86e4a' },
  { base: '#593622', shade: '#3a2013', highlight: '#734a32' },
] as const;

const HAIR_COLORS = [
  '#1b1b24',
  '#4a2e1b',
  '#8c5523',
  '#d4a54a',
  '#9e2a2b',
  '#b8bec8',
] as const;

const GEAR_COLORS = [
  { main: '#c0392b', trim: '#f0d060' },
  { main: '#2563eb', trim: '#93c5fd' },
  { main: '#16a34a', trim: '#bbf7d0' },
  { main: '#9333ea', trim: '#e9d5ff' },
  { main: '#ea580c', trim: '#fed7aa' },
  { main: '#0f766e', trim: '#99f6e4' },
  { main: '#374151', trim: '#d4a017' },
  { main: '#be185d', trim: '#fbcfe8' },
] as const;

type HairStyle = 'buzz' | 'mohawk' | 'spiky' | 'slick' | 'afro' | 'bald';
const HAIR_STYLES: readonly HairStyle[] = ['buzz', 'mohawk', 'spiky', 'slick', 'afro', 'bald'];

type FacialHair = 'none' | 'stubble' | 'goatee' | 'beard' | 'mustache';
const FACIAL_HAIRS: readonly FacialHair[] = ['none', 'stubble', 'goatee', 'beard', 'mustache'];

export default function FighterAvatar({
  fighter,
  size = 56,
  cornerColor = '#d4a017',
  facing = 'right',
  hitFlash = false,
}: FighterAvatarProps) {
  let s = (fighter.avatarSeed || 1337) >>> 0;
  let skin: (typeof SKIN_PALETTES)[number];
  let hairColor: string;
  let hairStyle: HairStyle;
  let facialHair: FacialHair;
  let gear: (typeof GEAR_COLORS)[number];
  let hasHeadband: boolean;

  [s, skin] = pickSeeded(s, SKIN_PALETTES);
  [s, hairColor] = pickSeeded(s, HAIR_COLORS);
  [s, hairStyle] = pickSeeded(s, HAIR_STYLES);
  [s, facialHair] = pickSeeded(s, FACIAL_HAIRS);
  [s, gear] = pickSeeded(s, GEAR_COLORS);
  const [, hbRoll] = seededNext(s);
  hasHeadband = hbRoll > 0.72;

  const isHeavy = fighter.weightClass === 'heavyweight' || fighter.weightClass === 'middleweight';
  const isLight = fighter.weightClass === 'flyweight' || fighter.weightClass === 'bantamweight';
  const shoulderX = isHeavy ? 3 : isLight ? 6 : 4;
  const shoulderW = 32 - shoulderX * 2;

  const isInjured = fighter.injury !== 'none';

  return (
    <div
      className={`fighter-avatar-frame${hitFlash ? ' fighter-avatar-frame--hit' : ''}`}
      style={{
        width: size,
        height: size,
        borderColor: cornerColor,
        boxShadow: `inset 0 0 0 2px #0b0b18, 0 0 10px ${cornerColor}33`,
      }}
    >
      <svg
        viewBox="0 0 32 32"
        width="100%"
        height="100%"
        shapeRendering="crispEdges"
        style={{
          display: 'block',
          transform: facing === 'left' ? 'scaleX(-1)' : undefined,
        }}
      >
        {/* Background gradient blocks */}
        <rect x="0" y="0" width="32" height="32" fill="#0d0e1c" />
        <rect x="0" y="0" width="32" height="10" fill={cornerColor} opacity="0.18" />
        <rect x="0" y="24" width="32" height="8" fill="#070710" />

        {/* Shoulders / Traps / Rashguard */}
        <rect x={shoulderX - 1} y="22" width={shoulderW + 2} height="10" fill="#05050a" />
        <rect x={shoulderX} y="23" width={shoulderW} height="9" fill={gear.main} />
        <rect x={shoulderX + 2} y="23" width={shoulderW - 4} height="2" fill={gear.trim} />
        <rect x="12" y="23" width="8" height="3" fill={skin.shade} />

        {/* Neck */}
        <rect x="12" y="19" width="8" height="5" fill="#05050a" />
        <rect x="13" y="19" width="6" height="5" fill={skin.shade} />

        {/* Ears (cauliflower hint) */}
        <rect x="8" y="12" width="2" height="4" fill="#05050a" />
        <rect x="9" y="13" width="1" height="2" fill={skin.shade} />
        <rect x="22" y="12" width="2" height="4" fill="#05050a" />
        <rect x="22" y="13" width="1" height="2" fill={skin.shade} />

        {/* Head outline & base */}
        <rect x="9" y="6" width="14" height="15" fill="#05050a" />
        <rect x="10" y="7" width="12" height="13" fill={skin.base} />
        {/* Jaw / Cheekbone shading */}
        <rect x="10" y="17" width="12" height="3" fill={skin.shade} />
        <rect x="10" y="7" width="2" height="10" fill={skin.shade} opacity="0.45" />
        <rect x="13" y="8" width="6" height="2" fill={skin.highlight} opacity="0.65" />

        {/* Hair styles */}
        {hairStyle === 'buzz' && (
          <>
            <rect x="10" y="6" width="12" height="3" fill={hairColor} />
            <rect x="9" y="7" width="1" height="3" fill={hairColor} />
            <rect x="22" y="7" width="1" height="3" fill={hairColor} />
          </>
        )}
        {hairStyle === 'mohawk' && (
          <>
            <rect x="14" y="2" width="4" height="6" fill="#05050a" />
            <rect x="15" y="3" width="2" height="5" fill={hairColor} />
          </>
        )}
        {hairStyle === 'spiky' && (
          <>
            <rect x="9" y="5" width="14" height="4" fill={hairColor} />
            <rect x="10" y="3" width="2" height="2" fill={hairColor} />
            <rect x="14" y="2" width="3" height="3" fill={hairColor} />
            <rect x="19" y="3" width="2" height="2" fill={hairColor} />
          </>
        )}
        {hairStyle === 'slick' && (
          <>
            <rect x="9" y="5" width="14" height="4" fill={hairColor} />
            <rect x="11" y="6" width="8" height="1" fill="#ffffff" opacity="0.22" />
          </>
        )}
        {hairStyle === 'afro' && (
          <>
            <rect x="7" y="3" width="18" height="8" fill="#05050a" />
            <rect x="8" y="4" width="16" height="6" fill={hairColor} />
          </>
        )}

        {/* Optional fight headband */}
        {hasHeadband && (
          <>
            <rect x="9" y="8" width="14" height="2" fill={gear.main} />
            <rect x="13" y="8" width="6" height="1" fill={gear.trim} />
          </>
        )}

        {/* Brows & Eyes (personality-reactive) */}
        {fighter.personality === 'cocky' ? (
          <>
            <rect x="11" y="11" width="4" height="1" fill="#111" />
            <rect x="17" y="10" width="4" height="1" fill="#111" />
          </>
        ) : fighter.personality === 'shy' ? (
          <>
            <rect x="11" y="10" width="4" height="1" fill="#111" />
            <rect x="17" y="10" width="4" height="1" fill="#111" />
          </>
        ) : (
          <>
            <rect x="11" y="11" width="4" height="1" fill="#111" />
            <rect x="17" y="11" width="4" height="1" fill="#111" />
          </>
        )}

        {/* Eyes */}
        <rect x="12" y="12" width="2" height="2" fill="#ffffff" />
        <rect x="13" y="12" width="1" height="2" fill="#111111" />
        <rect x="18" y="12" width="2" height="2" fill="#ffffff" />
        <rect x="19" y="12" width="1" height="2" fill="#111111" />

        {/* Nose */}
        <rect x="15" y="13" width="2" height="2" fill={skin.shade} />

        {/* Facial hair */}
        {facialHair === 'stubble' && (
          <rect x="11" y="17" width="10" height="3" fill={hairColor} opacity="0.35" />
        )}
        {facialHair === 'goatee' && (
          <>
            <rect x="14" y="16" width="4" height="4" fill={hairColor} />
          </>
        )}
        {facialHair === 'beard' && (
          <>
            <rect x="10" y="16" width="12" height="4" fill={hairColor} />
            <rect x="12" y="19" width="8" height="2" fill={hairColor} />
          </>
        )}
        {facialHair === 'mustache' && (
          <rect x="13" y="16" width="6" height="1" fill={hairColor} />
        )}

        {/* Mouth */}
        {fighter.personality === 'joker' || fighter.personality === 'cocky' ? (
          <>
            <rect x="14" y="17" width="5" height="1" fill="#ffffff" />
            <rect x="13" y="17" width="1" height="1" fill="#111" />
          </>
        ) : (
          <rect x="14" y="17" width="4" height="1" fill="#3b1d14" />
        )}

        {/* Gloves raised slightly in lower corners */}
        <rect x={shoulderX - 1} y="25" width="6" height="6" fill="#05050a" />
        <rect x={shoulderX} y="26" width="4" height="4" fill={gear.trim} />
        <rect x={32 - shoulderX - 5} y="25" width="6" height="6" fill="#05050a" />
        <rect x={32 - shoulderX - 4} y="26" width="4" height="4" fill={gear.trim} />

        {/* Injury overlay: bruised eye + cheek bandage */}
        {isInjured && (
          <>
            <rect x="17" y="12" width="4" height="3" fill="#6b21a8" opacity="0.65" />
            <rect x="11" y="15" width="4" height="2" fill="#f8fafc" />
            <rect x="12" y="15" width="2" height="2" fill="#e2e8f0" />
          </>
        )}

        {/* Title holder gold crown */}
        {fighter.titleHolder && (
          <>
            <rect x="11" y="1" width="10" height="4" fill="#05050a" />
            <rect x="12" y="2" width="8" height="2" fill="#facc15" />
            <rect x="12" y="1" width="2" height="1" fill="#fef08a" />
            <rect x="15" y="1" width="2" height="1" fill="#fef08a" />
            <rect x="18" y="1" width="2" height="1" fill="#fef08a" />
          </>
        )}
      </svg>
    </div>
  );
}
