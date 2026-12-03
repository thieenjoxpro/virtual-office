import { TILE_SIZE } from '@vo/shared';

export const T = TILE_SIZE;
/** Player must be this close to a chair / whiteboard to interact (world px). */
export const INTERACT_RADIUS = 56;
export const PLAYER_SPEED = 190;
/** 1.5 × (2 world px per art px) = 3 screen px per art pixel: crisp pixel art. */
export const CAMERA_ZOOM = 1.5;

export const COLORS = {
  background: 0x0b0e16,
} as const;
