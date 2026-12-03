import Phaser from 'phaser';
import { MAP_H, MAP_W, whiteboardTile, type UnitDto } from '@vo/shared';
import { COLORS, T, TEXT_RESOLUTION } from '../constants';

const hex = (color: string): number => Phaser.Display.Color.HexStringToColor(color).color;

export interface BoardSpot {
  unitId: string;
  x: number;
  y: number;
}

/** Draws floor, outer walls, unit zones (+ name plates) and whiteboards. */
export class ZoneRenderer {
  private zones: Phaser.GameObjects.Graphics;
  private labels: Phaser.GameObjects.Text[] = [];
  private boards: Phaser.GameObjects.GameObject[] = [];
  private units: UnitDto[] = [];
  private highlight: string | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly obstacles: Phaser.Physics.Arcade.StaticGroup,
  ) {
    this.drawFloorAndWalls();
    this.zones = scene.add.graphics().setDepth(1);
  }

  private drawFloorAndWalls(): void {
    const g = this.scene.add.graphics().setDepth(0);
    g.fillStyle(COLORS.floor).fillRect(0, 0, MAP_W * T, MAP_H * T);
    g.lineStyle(1, COLORS.floorGrid, 0.6);
    for (let x = 0; x <= MAP_W; x++) g.lineBetween(x * T, 0, x * T, MAP_H * T);
    for (let y = 0; y <= MAP_H; y++) g.lineBetween(0, y * T, MAP_W * T, y * T);

    const walls: [number, number, number, number][] = [
      [0, 0, MAP_W, 1],
      [0, MAP_H - 1, MAP_W, 1],
      [0, 0, 1, MAP_H],
      [MAP_W - 1, 0, 1, MAP_H],
    ];
    for (const [x, y, w, h] of walls) {
      const r = this.scene.add
        .rectangle(x * T, y * T, w * T, h * T, COLORS.wall)
        .setOrigin(0)
        .setDepth(2);
      this.obstacles.add(r);
    }
  }

  /** (Re)build zones and whiteboards. Returns whiteboard interaction spots. */
  setUnits(units: UnitDto[]): BoardSpot[] {
    this.units = units;
    this.labels.forEach((l) => l.destroy());
    this.boards.forEach((b) => {
      this.obstacles.remove(b, true, true);
    });
    this.labels = [];
    this.boards = [];

    const spots: BoardSpot[] = [];
    for (const u of units) {
      this.labels.push(
        this.scene.add
          .text(u.zoneX * T + 8, u.zoneY * T + 6, `${u.name} · ${u.code}`, {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '14px',
            fontStyle: 'bold',
            color: '#f8fafc',
            backgroundColor: u.color,
            padding: { x: 6, y: 2 },
            resolution: TEXT_RESOLUTION,
          })
          .setDepth(3),
      );

      const wb = whiteboardTile(u);
      const board = this.scene.add
        .rectangle(wb.x * T + 2, wb.y * T + 4, wb.w * T - 4, wb.h * T - 8, COLORS.whiteboard)
        .setOrigin(0)
        .setStrokeStyle(2, COLORS.whiteboardEdge)
        .setDepth(3);
      this.obstacles.add(board);
      const lines = this.scene.add.graphics().setDepth(4);
      lines.lineStyle(2, hex(u.color), 0.8);
      for (let i = 0; i < 3; i++)
        lines.lineBetween(wb.x * T + 8, wb.y * T + 10 + i * 6, wb.x * T + 20 + i * 12, wb.y * T + 10 + i * 6);
      const label = this.scene.add
        .text(wb.x * T + (wb.w * T) / 2, wb.y * T - 2, 'Board', {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '10px',
          color: '#cbd5e1',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5, 1)
        .setDepth(4);
      this.boards.push(board, lines, label);
      spots.push({ unitId: u.id, x: wb.x * T + (wb.w * T) / 2, y: (wb.y + wb.h) * T + 8 });
    }
    this.redrawZones();
    return spots;
  }

  setHighlight(unitId: string | null): void {
    if (unitId === this.highlight) return;
    this.highlight = unitId;
    this.redrawZones();
  }

  private redrawZones(): void {
    const g = this.zones.clear();
    for (const u of this.units) {
      const active = this.highlight === null || this.highlight === u.id;
      const color = hex(u.color);
      g.fillStyle(color, this.highlight === u.id ? 0.32 : active ? 0.18 : 0.06);
      g.fillRect(u.zoneX * T, u.zoneY * T, u.zoneW * T, u.zoneH * T);
      g.lineStyle(this.highlight === u.id ? 4 : 2, color, active ? 0.9 : 0.3);
      g.strokeRect(u.zoneX * T, u.zoneY * T, u.zoneW * T, u.zoneH * T);
    }
  }
}
