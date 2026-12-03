import Phaser from 'phaser';
import { whiteboardTile, type RoomSnapshot, type UnitDto } from '@vo/shared';
import { T } from '../constants';
import { ART, mix, uiText } from '../art/pixel';

export interface BoardSpot {
  unitId: string;
  x: number;
  y: number;
}

type Layout = RoomSnapshot['layout'];

/** Depth for things standing on the floor: lower edge in world px (y-sorting). */
export const depthAt = (bottomY: number): number => 100 + bottomY;

const hex = (color: string): number => Phaser.Display.Color.HexStringToColor(color).color;

/**
 * Builds the static office: wooden floor, department carpets, walls with windows, signs,
 * whiteboards, shelves, plants and the lobby (sofa, coffee corner). Rebuilt when the layout changes.
 */
export class ZoneRenderer {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private colliders: Phaser.GameObjects.Rectangle[] = [];
  private outline: Phaser.GameObjects.Graphics | null = null;
  private units: UnitDto[] = [];
  private highlight: string | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly obstacles: Phaser.Physics.Arcade.StaticGroup,
  ) {}

  build(layout: Layout, units: UnitDto[]): BoardSpot[] {
    this.clear();
    this.units = units;
    const { mapW, mapH } = layout;
    const s = this.scene;

    this.keep(
      s.add
        .tileSprite(0, 0, mapW * T, mapH * T, 'floor-wood')
        .setOrigin(0)
        .setTileScale(ART)
        .setDepth(-100),
    );
    this.drawLobby(layout);

    for (const u of units) {
      const tint = mix(u.color, '#1b2030', 0.62);
      this.keep(
        s.add
          .tileSprite(u.zoneX * T, u.zoneY * T, u.zoneW * T, u.zoneH * T, 'carpet')
          .setOrigin(0)
          .setTileScale(ART)
          .setTint(tint)
          .setDepth(-90),
      );
    }
    this.outline = s.add.graphics().setDepth(-80);
    this.keep(this.outline);

    this.drawWalls(mapW, mapH);
    const spots = units.map((u) => this.drawUnitFurniture(u));
    this.redrawOutline();
    return spots;
  }

  setHighlight(unitId: string | null): void {
    if (unitId === this.highlight) return;
    this.highlight = unitId;
    this.redrawOutline();
  }

  private redrawOutline(): void {
    const g = this.outline?.clear();
    if (!g) return;
    for (const u of this.units) {
      const on = this.highlight === u.id;
      const dim = this.highlight !== null && !on;
      const color = hex(u.color);
      if (dim) {
        g.fillStyle(0x0b0e16, 0.45).fillRect(u.zoneX * T, u.zoneY * T, u.zoneW * T, u.zoneH * T);
      }
      g.lineStyle(on ? 4 : 2, color, dim ? 0.25 : on ? 1 : 0.7);
      g.strokeRect(u.zoneX * T + 1, u.zoneY * T + 1, u.zoneW * T - 2, u.zoneH * T - 2);
    }
  }

  private drawWalls(mapW: number, mapH: number): void {
    const s = this.scene;
    // Back wall: cap row + a face row with windows.
    this.keep(
      s.add
        .tileSprite(0, 0, mapW * T, T, 'wall-cap')
        .setOrigin(0)
        .setTileScale(ART)
        .setDepth(-70),
    );
    for (let x = 1; x < mapW - 1; x++) {
      const key = x % 5 === 2 ? 'wall-window' : 'wall-face';
      this.keep(
        s.add
          .image(x * T, T, key)
          .setOrigin(0)
          .setScale(ART)
          .setDepth(-70),
      );
    }
    this.solid(0, 0, mapW, 2);
    // Side + front walls: caps only (top-down).
    const caps: [number, number, number, number][] = [
      [0, 0, 1, mapH],
      [mapW - 1, 0, 1, mapH],
      [0, mapH - 1, mapW, 1],
    ];
    for (const [x, y, w, h] of caps) {
      this.keep(
        s.add
          .tileSprite(x * T, y * T, w * T, h * T, 'wall-cap')
          .setOrigin(0)
          .setTileScale(ART)
          .setDepth(depthAt(mapH * T) + 1),
      );
      this.solid(x, y, w, h);
    }
  }

  private drawUnitFurniture(u: UnitDto): BoardSpot {
    const s = this.scene;
    // Department sign.
    this.keep(
      uiText(s, u.zoneX * T + 10, u.zoneY * T + 8, `${u.name}`, {
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: u.color,
        padding: { x: 8, y: 3 },
      }).setDepth(depthAt(u.zoneY * T + T)),
    );

    // Whiteboard with sticky notes in the department color.
    const wb = whiteboardTile(u);
    const bx = wb.x * T;
    const by = wb.y * T - 6;
    this.keep(
      s.add
        .image(bx, by, 'whiteboard')
        .setOrigin(0)
        .setScale(ART)
        .setDepth(depthAt(by + 28)),
    );
    const notes = s.add.graphics().setDepth(depthAt(by + 28) + 1);
    const noteColors = [hex(u.color), 0xf6d77a, 0x9fd3ff];
    [
      [38, 6],
      [48, 6],
      [38, 15],
      [50, 16],
    ].forEach(([nx, ny], i) => notes.fillStyle(noteColors[i % 3]!, 1).fillRect(bx + nx!, by + ny!, 8, 7));
    this.keep(notes);
    this.keep(
      uiText(s, bx + T, by - 2, 'Bảng task', { fontSize: '10px', color: '#cbd5e1' })
        .setOrigin(0.5, 1)
        .setDepth(depthAt(by + 28) + 2),
    );
    this.solid(wb.x, wb.y, wb.w, wb.h);

    // Bookshelf left of the whiteboard (if the zone is wide enough), plants in the bottom corners.
    if (u.zoneW >= 14) this.prop('bookshelf', (u.zoneX + u.zoneW - 5) * T, (u.zoneY + 1) * T + 12, 1, 1);
    this.prop('plant', u.zoneX * T + 6, (u.zoneY + u.zoneH - 1) * T + 28);
    this.prop('plant', (u.zoneX + u.zoneW - 1) * T + 2, (u.zoneY + u.zoneH - 1) * T + 28);

    return { unitId: u.id, x: bx + T, y: (wb.y + wb.h) * T + 10 };
  }

  private drawLobby(layout: Layout): void {
    const s = this.scene;
    const { lobby, spawn } = layout;
    this.keep(
      s.add
        .tileSprite(lobby.x * T, lobby.y * T, lobby.w * T, lobby.h * T, 'lobby-floor')
        .setOrigin(0)
        .setTileScale(ART)
        .setDepth(-95),
    );
    const left = lobby.x * T;
    const right = (lobby.x + lobby.w) * T;
    const top = lobby.y * T;
    const bottom = (lobby.y + lobby.h) * T;

    // Lounge (left): rug, sofa, coffee table, lamp.
    const lx = left + 2 * T;
    this.keep(
      s.add
        .tileSprite(lx - 8, top + 30, 7 * T, 4 * T, 'rug')
        .setOrigin(0)
        .setTileScale(ART)
        .setDepth(-85),
    );
    this.prop('sofa', lx + 6, top + 30 + 40, 1);
    this.prop('coffee-table', lx + 2 * T, top + 30 + 3 * T, 1);
    this.prop('lamp', lx - 4, top + 30 + 64);

    // Coffee corner (right): machine, water cooler, plants.
    this.prop('coffee-machine', right - 4 * T, top + 34 + 2);
    this.prop('water-cooler', right - 2.6 * T, top + 34 + 20);
    this.prop('plant', right - 1.2 * T, bottom - 6);
    this.prop('plant', left + 6, bottom - 6);

    this.prop('plant', (spawn.x - 6) * T, (spawn.y + 1) * T);
    this.prop('plant', (spawn.x + 5.5) * T, (spawn.y + 1) * T);

    // Welcome mat with the office name at the spawn point.
    const mat = s.add.graphics().setDepth(-84);
    mat.fillStyle(0x111827, 0.55).fillRoundedRect((spawn.x - 4) * T, (spawn.y - 0.6) * T, 8 * T, 1.9 * T, 10);
    mat
      .lineStyle(2, 0x38bdf8, 0.6)
      .strokeRoundedRect((spawn.x - 4) * T, (spawn.y - 0.6) * T, 8 * T, 1.9 * T, 10);
    this.keep(mat);
    this.keep(
      uiText(s, spawn.x * T, (spawn.y + 0.72) * T, 'Sảnh · WASD để đi · E để tương tác', {
        fontSize: '11px',
        color: '#7dd3fc',
      })
        .setOrigin(0.5)
        .setDepth(-83),
    );
  }

  /**
   * Places a pixel-art prop with its lower edge at y (world px) and a collider over its footprint.
   * `fh` = footprint height in tiles (default: about a third of a tile).
   */
  private prop(key: string, x: number, bottomY: number, footTiles = 0.35, wFactor = 0.8): void {
    const img = this.scene.add
      .image(x, bottomY, key)
      .setOrigin(0, 1)
      .setScale(ART)
      .setDepth(depthAt(bottomY));
    this.keep(img);
    const shadow = this.scene.add
      .image(x + img.displayWidth / 2, bottomY - 2, 'shadow')
      .setScale((img.displayWidth / 32) * 1.1, ART)
      .setDepth(depthAt(bottomY) - 1);
    this.keep(shadow);
    const fw = img.displayWidth * wFactor;
    const fh = Math.max(8, footTiles * T);
    const r = this.scene.add
      .rectangle(x + (img.displayWidth - fw) / 2, bottomY - fh, fw, fh)
      .setOrigin(0)
      .setVisible(false);
    this.obstacles.add(r);
    this.colliders.push(r);
  }

  private solid(x: number, y: number, w: number, h: number): void {
    const r = this.scene.add
      .rectangle(x * T, y * T, w * T, h * T)
      .setOrigin(0)
      .setVisible(false);
    this.obstacles.add(r);
    this.colliders.push(r);
  }

  private keep<O extends Phaser.GameObjects.GameObject>(o: O): O {
    this.objects.push(o);
    return o;
  }

  private clear(): void {
    this.objects.forEach((o) => o.destroy());
    this.colliders.forEach((r) => this.obstacles.remove(r, true, true));
    this.objects = [];
    this.colliders = [];
    this.outline = null;
  }
}
