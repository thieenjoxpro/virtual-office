import type { SessionStatus } from '@vo/shared';

/**
 * Single place describing how each status looks — in the Phaser scene AND in React badges.
 * To switch to real sprites later, replace the shape-related fields with sprite/animation keys
 * and update MemberNpc.applyVisual(); nothing else needs to change.
 */
export interface StatusVisual {
  /** Badge / accent color (CSS hex). */
  color: string;
  /** Monitor fill (0xRRGGBB) or null when the screen is off. */
  monitor: number | null;
  /** Alternate monitor color → blinking screen. */
  monitorBlink?: number;
  /** NPC sitting at the desk? (false → empty chair) */
  seated: boolean;
  npcAlpha: number;
  /** Small icon above the head. */
  icon: string | null;
  iconColor?: string;
  iconAnim?: 'blink' | 'bounce';
  /** Subtle "typing" shake. */
  typing: boolean;
  /** Glowing outline around the NPC. */
  glow: number | null;
}

export type VisualKey = SessionStatus | 'NONE';

export const STATUS_VISUALS: Record<VisualKey, StatusVisual> = {
  CODING: {
    color: '#22c55e',
    monitor: 0x4ade80,
    seated: true,
    npcAlpha: 1,
    icon: null,
    typing: true,
    glow: null,
  },
  THINKING: {
    color: '#60a5fa',
    monitor: 0x93c5fd,
    seated: true,
    npcAlpha: 1,
    icon: '…',
    iconColor: '#e2e8f0',
    iconAnim: 'blink',
    typing: false,
    glow: null,
  },
  TESTING: {
    color: '#a855f7',
    monitor: 0x22c55e,
    monitorBlink: 0xef4444,
    seated: true,
    npcAlpha: 1,
    icon: null,
    typing: false,
    glow: null,
  },
  WAITING_INPUT: {
    color: '#facc15',
    monitor: 0xfde68a,
    seated: true,
    npcAlpha: 1,
    icon: '!',
    iconColor: '#facc15',
    iconAnim: 'bounce',
    typing: false,
    glow: 0xfacc15,
  },
  BLOCKED: {
    color: '#ef4444',
    monitor: 0xdc2626,
    seated: true,
    npcAlpha: 1,
    icon: '⛔',
    iconColor: '#ef4444',
    typing: false,
    glow: null,
  },
  IDLE: {
    color: '#94a3b8',
    monitor: null,
    seated: true,
    npcAlpha: 0.4,
    icon: 'z',
    iconColor: '#94a3b8',
    typing: false,
    glow: null,
  },
  DONE: {
    color: '#475569',
    monitor: null,
    seated: false,
    npcAlpha: 1,
    icon: null,
    typing: false,
    glow: null,
  },
  NONE: {
    color: '#475569',
    monitor: null,
    seated: false,
    npcAlpha: 1,
    icon: null,
    typing: false,
    glow: null,
  },
};

export const visualKey = (status: SessionStatus | null | undefined): VisualKey => status ?? 'NONE';
