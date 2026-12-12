// ── NPC Portrait & Speaker Registry ─────────────────────
// Maps dialog speakers to their pixel-art portraits and accent colors.
// Preserves all 5 existing main preset characters and custom portraits.

export interface SpeakerProfile {
  portrait: string | null;
  accentColor: string;
  badgeIcon: string;
}

export const NPC_PORTRAITS = {
  wife: '/portraits/npcs/wife.png',
  promoter: '/portraits/npcs/promoter.png',
  trainer: '/portraits/npcs/trainer.png',
  rival: '/portraits/npcs/rival.png',
  scout: '/portraits/npcs/scout.png',
  sponsor: '/portraits/npcs/sponsor.png',
} as const;

export function resolveSpeakerProfile(
  speaker: string,
  explicitPortrait?: string,
  managerPortrait?: string,
): SpeakerProfile {
  const key = speaker.toUpperCase();

  if (explicitPortrait) {
    return {
      portrait: explicitPortrait,
      accentColor: '#f0d060',
      badgeIcon: '★',
    };
  }

  if (key.includes('WIFE')) {
    return { portrait: NPC_PORTRAITS.wife, accentColor: '#f43f5e', badgeIcon: '☎' };
  }

  if (
    key.includes('PROMOTER') ||
    key.includes('ANNOUNCER') ||
    key.includes('ARENA') ||
    key.includes('FIGHT DAY')
  ) {
    return { portrait: NPC_PORTRAITS.promoter, accentColor: '#d4a017', badgeIcon: '★' };
  }

  if (
    key.includes('TRAINER') ||
    key.includes('COACH') ||
    key.includes('TRAINING') ||
    key.includes('GYM') ||
    key.includes('CONTRACTOR') ||
    key.includes('MAINTENANCE')
  ) {
    return { portrait: NPC_PORTRAITS.trainer, accentColor: '#4ade80', badgeIcon: '⚡' };
  }

  if (key.includes('RIVAL')) {
    return { portrait: NPC_PORTRAITS.rival, accentColor: '#ef4444', badgeIcon: '!' };
  }

  if (
    key.includes('SCOUT') ||
    key.includes('STREETS') ||
    key.includes('HUSTLE')
  ) {
    return { portrait: NPC_PORTRAITS.scout, accentColor: '#60a5fa', badgeIcon: '◎' };
  }

  if (
    key.includes('SPONSOR') ||
    key.includes('AGENT') ||
    key.includes('MEDIA') ||
    key.includes('PODCAST') ||
    key.includes('FAN')
  ) {
    return { portrait: NPC_PORTRAITS.sponsor, accentColor: '#f59e0b', badgeIcon: '$' };
  }

  if (
    key === 'YOU' ||
    key.includes('INNER VOICE') ||
    key.includes('YOUR DESK') ||
    key.includes('MANAGER') ||
    key.includes('OBJECTIVE') ||
    key.includes('MISSION')
  ) {
    return {
      portrait: managerPortrait ?? null,
      accentColor: '#f0d060',
      badgeIcon: '▶',
    };
  }

  if (key.includes('ACCOUNTANT') || key.includes('FINANCE')) {
    return { portrait: null, accentColor: '#4ade80', badgeIcon: '$' };
  }

  if (key.includes('NEWS') || key.includes('FRONT DESK')) {
    return { portrait: null, accentColor: '#60a5fa', badgeIcon: '!' };
  }

  if (key.includes('SETTINGS') || key.includes('SYSTEM') || key.includes('CONTRACTS')) {
    return { portrait: null, accentColor: '#a78bfa', badgeIcon: '⚙' };
  }

  return { portrait: null, accentColor: '#d4a017', badgeIcon: '★' };
}
