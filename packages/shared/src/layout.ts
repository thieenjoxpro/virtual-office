/** Map / layout shared by the API (snapshot) and the game client. All values are in tiles. */
export const TILE_SIZE = 32;

export interface ZoneLike {
  zoneX: number;
  zoneY: number;
  zoneW: number;
  zoneH: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OfficeLayout {
  mapW: number;
  mapH: number;
  zones: Record<string, ZoneLike>;
  /** Desk top-left tile (desk = 2×1 tiles, chair on the tile below). */
  desks: Record<string, { x: number; y: number }>;
  /** Open area under the departments: sofas, plants, coffee — and where the player spawns. */
  lobby: Rect;
  spawn: { x: number; y: number };
}

const DESK_CELL_W = 6;
const DESK_CELL_H = 4;
const ZONE_HEADER = 4;
const MIN_ZONE_W = 14;
const CORRIDOR = 2;
const MAX_ROW_W = 62;
const MARGIN = 2;
const LOBBY_H = 7;
const MIN_CONTENT_W = 30;

/** Desk columns for a department of `n` people. */
const columnsFor = (n: number): number => (n <= 2 ? 2 : n <= 6 ? 3 : 4);

export function zoneSize(memberCount: number): { w: number; h: number } {
  const cols = columnsFor(memberCount);
  const rows = Math.max(1, Math.ceil(memberCount / cols));
  return { w: Math.max(MIN_ZONE_W, cols * DESK_CELL_W + 2), h: ZONE_HEADER + rows * DESK_CELL_H };
}

/**
 * Packs department zones in rows (left → right, wrapping at MAX_ROW_W), desks in a grid inside each
 * zone, and a lobby across the bottom. Deterministic for a given input order.
 */
export function computeLayout(units: { id: string; memberIds: string[] }[]): OfficeLayout {
  const zones: OfficeLayout['zones'] = {};
  const desks: OfficeLayout['desks'] = {};
  let x = MARGIN;
  let y = MARGIN;
  let rowH = 0;
  let contentW = MIN_CONTENT_W;

  for (const u of units) {
    const { w, h } = zoneSize(u.memberIds.length);
    if (x > MARGIN && x + w > MARGIN + MAX_ROW_W) {
      x = MARGIN;
      y += rowH + CORRIDOR;
      rowH = 0;
    }
    zones[u.id] = { zoneX: x, zoneY: y, zoneW: w, zoneH: h };
    const cols = columnsFor(u.memberIds.length);
    u.memberIds.forEach((id, i) => {
      desks[id] = {
        x: x + 2 + (i % cols) * DESK_CELL_W,
        y: y + ZONE_HEADER + Math.floor(i / cols) * DESK_CELL_H,
      };
    });
    contentW = Math.max(contentW, x + w - MARGIN);
    rowH = Math.max(rowH, h);
    x += w + CORRIDOR;
  }

  const lobbyY = units.length ? y + rowH + CORRIDOR : MARGIN;
  const lobby = { x: MARGIN, y: lobbyY, w: contentW, h: LOBBY_H };
  return {
    mapW: contentW + MARGIN * 2,
    mapH: lobbyY + LOBBY_H + MARGIN,
    zones,
    desks,
    lobby,
    spawn: { x: lobby.x + Math.floor(lobby.w / 2), y: lobby.y + Math.floor(lobby.h / 2) },
  };
}

/** Whiteboard sits in the top-right corner of each unit zone (2×1 tiles). */
export function whiteboardTile(zone: ZoneLike): Rect {
  return { x: zone.zoneX + zone.zoneW - 3, y: zone.zoneY + 1, w: 2, h: 1 };
}

/** UI label for a status; non-DEV units say "WORKING" instead of "CODING". */
export function statusLabel(status: string, unitCode?: string): string {
  if (status === 'CODING' && unitCode && unitCode !== 'DEV') return 'WORKING';
  return status.replace('_', ' ');
}
