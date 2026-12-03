/** Map / layout constants shared by seed and the game client. */
export const TILE_SIZE = 32;
export const MAP_W = 40;
export const MAP_H = 28;

export interface ZoneLike {
  zoneX: number;
  zoneY: number;
  zoneW: number;
  zoneH: number;
}

/** Whiteboard sits in the top-right corner of each unit zone (2×1 tiles). */
export function whiteboardTile(zone: ZoneLike): { x: number; y: number; w: number; h: number } {
  return { x: zone.zoneX + zone.zoneW - 3, y: zone.zoneY + 1, w: 2, h: 1 };
}

/** UI label for a status; non-DEV units say "WORKING" instead of "CODING". */
export function statusLabel(status: string, unitCode?: string): string {
  if (status === 'CODING' && unitCode && unitCode !== 'DEV') return 'WORKING';
  return status.replace('_', ' ');
}
