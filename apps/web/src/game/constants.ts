import { TILE_SIZE } from '@vo/shared';

export const T = TILE_SIZE;
export const INTERACT_RADIUS = 48;
export const PLAYER_SPEED = 180;
export const CAMERA_ZOOM = 1.5;
export const TEXT_RESOLUTION = 3;

export const COLORS = {
  background: 0x0f172a,
  floor: 0x1e293b,
  floorGrid: 0x273449,
  wall: 0x334155,
  desk: 0x8b5a2b,
  deskEdge: 0x5c3a1a,
  monitorFrame: 0x111827,
  chair: 0x3f3f46,
  humanBody: 0xf97316,
  agentBody: 0x14b8a6,
  skin: 0xfcd9b6,
  robotHead: 0xcbd5e1,
  whiteboard: 0xf8fafc,
  whiteboardEdge: 0x94a3b8,
  player: 0xffffff,
  playerRing: 0x0ea5e9,
} as const;

export const tileCenter = (tx: number, ty: number) => ({ x: tx * T + T / 2, y: ty * T + T / 2 });
