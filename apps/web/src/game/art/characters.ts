import type Phaser from 'phaser';
import { hash, paint, pick, type Px } from './pixel';

const OUTLINE = '#141821';
const SKINS = ['#f6d5bd', '#ecc39f', '#dcaa82', '#c58b62'] as const;
const HAIRS = ['#1d1916', '#3a2a20', '#5b3b24', '#8a5a2e', '#2b2b38', '#7a2e12', '#c9a15a'] as const;
const SHIRTS = [
  '#e25555',
  '#ef8a3a',
  '#e9c046',
  '#45b36b',
  '#2fb3c4',
  '#4a7fe0',
  '#8b67e0',
  '#e0619e',
  '#eef1f5',
  '#3d4a5c',
] as const;
const STYLES = ['short', 'long', 'bun', 'spiky', 'bob'] as const;
type HairStyle = (typeof STYLES)[number];

export interface Look {
  key: string;
  skin: string;
  hair: string;
  style: HairStyle;
  shirt: string;
  robot: boolean;
}

/** Same avatar key → same person, everywhere. */
export function lookFor(avatarKey: string, robot = false): Look {
  const h = hash(avatarKey);
  return {
    key: `${avatarKey}${robot ? '-bot' : ''}`,
    skin: pick(SKINS, h),
    hair: pick(HAIRS, h >>> 3),
    style: pick(STYLES, h >>> 7),
    shirt: pick(SHIRTS, h >>> 11),
    robot,
  };
}

const shade = (hex: string, f: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `#${((c(n >> 16) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).padStart(6, '0')}`;
};

/** Back of the head (seen from behind, sitting at the desk). */
function headFromBehind(px: Px, l: Look, top: number): void {
  const hair = l.hair;
  const hi = shade(hair, 1.45);
  px(4, top, 8, 8, OUTLINE);
  px(3, top + 1, 10, 6, OUTLINE);
  px(5, top + 1, 6, 6, hair);
  px(4, top + 2, 8, 5, hair);
  px(6, top + 1, 3, 1, hi);
  px(5, top + 2, 1, 2, hi);
  // ears
  px(3, top + 4, 1, 2, l.skin);
  px(12, top + 4, 1, 2, l.skin);
  if (l.style === 'bun') {
    px(6, top - 2, 4, 3, OUTLINE);
    px(7, top - 2, 2, 2, shade(hair, 0.8));
  } else if (l.style === 'spiky') {
    px(5, top - 1, 1, 1, hair);
    px(7, top - 1, 1, 1, hair);
    px(9, top - 1, 1, 1, hair);
    px(11, top, 1, 1, hair);
  }
}

function robotHead(px: Px, top: number): void {
  px(4, top, 8, 8, OUTLINE);
  px(5, top + 1, 6, 6, '#c3cbd6');
  px(5, top + 1, 6, 1, '#e5e9ef');
  px(7, top - 2, 2, 2, OUTLINE);
  px(7, top - 3, 2, 1, '#38e1c4');
}

/**
 * Seated, seen from behind (16×16): head, shoulders, arms on the desk.
 * frame 0/1 alternate the elbows for the typing animation.
 */
export function seatedTexture(scene: Phaser.Scene, l: Look, frame: 0 | 1): string {
  return paint(scene, `seat-${l.key}-${frame}`, 16, 17, (px) => {
    const shirt = l.robot ? '#2fa39a' : l.shirt;
    const dark = shade(shirt, 0.72);
    const top = 2;
    // torso
    px(1, top + 8, 14, 7, OUTLINE);
    px(2, top + 9, 12, 6, shirt);
    px(2, top + 9, 2, 6, dark);
    px(12, top + 9, 2, 6, dark);
    px(6, top + 9, 4, 1, shade(shirt, 1.15));
    // neck
    px(6, top + 7, 4, 2, l.robot ? '#8d97a5' : shade(l.skin, 0.85));
    // arms reaching forward (to the keyboard): elbows bob while typing
    const e = frame === 0 ? 0 : 1;
    px(0, top + 9 - e, 2, 4, OUTLINE);
    px(14, top + 8 + e, 2, 4, OUTLINE);
    px(0, top + 10 - e, 1, 2, dark);
    px(15, top + 9 + e, 1, 2, dark);
    if (l.robot) robotHead(px, top);
    else {
      headFromBehind(px, l, top);
      if (l.style === 'long' || l.style === 'bob') {
        const len = l.style === 'long' ? 5 : 2;
        px(4, top + 7, 8, len, OUTLINE);
        px(5, top + 7, 6, len - 1, l.hair);
      }
    }
  });
}

/** Standing player, 16×24, facing down / up / side (left; flip for right), 2 walk frames. */
export type Facing = 'down' | 'up' | 'side';

export function playerTexture(scene: Phaser.Scene, l: Look, facing: Facing, frame: 0 | 1): string {
  return paint(scene, `player-${l.key}-${facing}-${frame}`, 16, 24, (px) => {
    const shirt = l.shirt;
    const dark = shade(shirt, 0.72);
    const pants = '#2c3446';
    const shoe = '#141821';
    const step = frame === 1;
    // shadow is a separate image; legs
    if (facing === 'side') {
      px(6, 17, 4, 6, OUTLINE);
      px(7, 17, 2, 5, pants);
      if (step) {
        px(4, 18, 3, 5, OUTLINE);
        px(5, 18, 1, 4, pants);
        px(9, 18, 3, 5, OUTLINE);
        px(10, 18, 1, 4, pants);
      }
      px(6, 22, 5, 2, shoe);
    } else {
      const l1 = step ? 1 : 0;
      px(4, 17, 4, 6 - l1, OUTLINE);
      px(8, 17, 4, 6 - (1 - l1), OUTLINE);
      px(5, 17, 2, 5 - l1, pants);
      px(9, 17, 2, 5 - (1 - l1), pants);
      px(4, 22 - l1, 3, 1, shoe);
      px(9, 22 - (1 - l1), 3, 1, shoe);
    }
    // torso + arms
    px(3, 10, 10, 8, OUTLINE);
    px(4, 11, 8, 6, shirt);
    px(4, 11, 1, 6, dark);
    px(11, 11, 1, 6, dark);
    if (facing === 'side') {
      px(7, 11, 3, 6, OUTLINE);
      px(8, 12, 1, 4, dark);
    } else {
      const a = step ? 1 : 0;
      px(2, 11 + a, 2, 5, OUTLINE);
      px(12, 12 - a, 2, 5, OUTLINE);
      px(2, 15 + a, 1, 1, l.skin);
      px(13, 16 - a, 1, 1, l.skin);
    }
    // head
    px(3, 1, 10, 10, OUTLINE);
    px(4, 2, 8, 8, l.skin);
    const hair = l.hair;
    const hi = shade(hair, 1.45);
    if (facing === 'up') {
      px(4, 2, 8, 8, hair);
      px(5, 2, 3, 1, hi);
    } else if (facing === 'down') {
      px(4, 2, 8, 3, hair);
      px(4, 5, 1, 2, hair);
      px(11, 5, 1, 2, hair);
      px(5, 2, 3, 1, hi);
      px(6, 6, 1, 2, OUTLINE); // eyes
      px(9, 6, 1, 2, OUTLINE);
      px(5, 8, 1, 1, shade(l.skin, 0.9)); // cheeks
      px(10, 8, 1, 1, shade(l.skin, 0.9));
    } else {
      px(4, 2, 8, 3, hair);
      px(8, 5, 4, 3, hair);
      px(5, 2, 3, 1, hi);
      px(5, 6, 1, 2, OUTLINE); // eye (facing left)
    }
    if (l.style === 'long' && facing !== 'down') {
      px(4, 9, 8, 3, hair);
    }
  });
}
