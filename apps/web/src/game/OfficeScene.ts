import Phaser from 'phaser';
import { MAP_H, MAP_W, type MemberDto, type UnitDto } from '@vo/shared';
import { selectControlsLocked, useOfficeStore, type OfficeState } from '../store/officeStore';
import { CAMERA_ZOOM, COLORS, T, tileCenter } from './constants';
import { Player } from './entities/Player';
import { MemberNpc } from './entities/MemberNpc';
import { ZoneRenderer, type BoardSpot } from './systems/ZoneRenderer';
import { InteractionSystem } from './systems/InteractionSystem';

/**
 * The office. Reads everything from the Zustand store (single source of truth) via subscribe;
 * never fetches. User intents go out through gameBus.
 */
export class OfficeScene extends Phaser.Scene {
  private player!: Player;
  private zones!: ZoneRenderer;
  private interaction!: InteractionSystem;
  private obstacles!: Phaser.Physics.Arcade.StaticGroup;
  private npcs = new Map<string, MemberNpc>();
  private boardSpots: BoardSpot[] = [];
  private unsubscribe: (() => void) | null = null;
  private following = true;
  private lastReport = 0;

  constructor() {
    super('OfficeScene');
  }

  create(): void {
    const w = MAP_W * T;
    const h = MAP_H * T;
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.physics.world.setBounds(0, 0, w, h);

    this.obstacles = this.physics.add.staticGroup();
    this.zones = new ZoneRenderer(this, this.obstacles);
    this.interaction = new InteractionSystem(this);

    const spawn = tileCenter(Math.floor(MAP_W / 2) - 1, Math.floor(MAP_H / 2) - 1);
    this.player = new Player(this, spawn.x + T / 2, spawn.y + T / 2);
    this.physics.add.collider(this.player.sprite, this.obstacles);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, w, h).setZoom(CAMERA_ZOOM);
    cam.startFollow(this.player.sprite, true, 0.12, 0.12);

    const state = useOfficeStore.getState();
    this.syncUnits(Object.values(state.units));
    this.syncMembers(state.members);
    this.zones.setHighlight(state.unitFilter);
    this.applyDimming(state);

    this.unsubscribe = useOfficeStore.subscribe((s, prev) => this.onStore(s, prev));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.unsubscribe?.());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.unsubscribe?.());
  }

  private onStore(s: OfficeState, prev: OfficeState): void {
    if (s.units !== prev.units) this.syncUnits(Object.values(s.units));
    if (s.members !== prev.members) this.syncMembers(s.members);
    if (s.unitFilter !== prev.unitFilter || s.members !== prev.members) {
      this.zones.setHighlight(s.unitFilter);
      this.applyDimming(s);
    }
    if (s.focus && s.focus !== prev.focus) this.panTo(s.focus.memberId);
    if (selectControlsLocked(s) !== selectControlsLocked(prev)) {
      // Release held keys so the player doesn't keep walking after a panel closes.
      this.input.keyboard?.resetKeys();
    }
  }

  private syncUnits(units: UnitDto[]): void {
    this.boardSpots = this.zones.setUnits(units);
    this.refreshTargets();
  }

  private syncMembers(members: Record<string, MemberDto>): void {
    for (const [id, npc] of this.npcs) {
      if (!members[id]) {
        npc.destroy();
        this.npcs.delete(id);
      }
    }
    for (const m of Object.values(members)) {
      const npc = this.npcs.get(m.id);
      if (npc) npc.update(m);
      else this.npcs.set(m.id, new MemberNpc(this, m, this.obstacles));
    }
    this.refreshTargets();
  }

  private applyDimming(s: OfficeState): void {
    for (const [id, npc] of this.npcs) {
      const m = s.members[id];
      npc.setDimmed(!!s.unitFilter && !!m && m.unitId !== s.unitFilter);
    }
  }

  private refreshTargets(): void {
    this.interaction.setTargets([
      ...[...this.npcs.values()].map((n) => ({ kind: 'member' as const, id: n.memberId, x: n.x, y: n.y })),
      ...this.boardSpots.map((b) => ({ kind: 'board' as const, id: b.unitId, x: b.x, y: b.y })),
    ]);
  }

  private panTo(memberId: string): void {
    const npc = this.npcs.get(memberId);
    if (!npc) return;
    const cam = this.cameras.main;
    cam.stopFollow();
    this.following = false;
    cam.pan(npc.x, npc.y, 600, 'Sine.easeInOut');
  }

  override update(time: number): void {
    const s = useOfficeStore.getState();
    const locked = selectControlsLocked(s);
    this.player.update(locked);
    if (!this.following && this.player.moving) {
      this.cameras.main.startFollow(this.player.sprite, true, 0.12, 0.12);
      this.following = true;
    }
    this.interaction.update(this.player.x, this.player.y, locked);
    if (time - this.lastReport > 100) {
      this.lastReport = time;
      const { x, y } = s.player;
      if (Math.abs(x - this.player.x) > 1 || Math.abs(y - this.player.y) > 1)
        s.setPlayer(this.player.x, this.player.y);
    }
  }
}
