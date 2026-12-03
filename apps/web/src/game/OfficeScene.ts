import Phaser from 'phaser';
import type { MemberDto, RoomSnapshot } from '@vo/shared';
import { selectControlsLocked, useOfficeStore, type OfficeState } from '../store/officeStore';
import { CAMERA_ZOOM, COLORS, T } from './constants';
import { Player } from './entities/Player';
import { MemberNpc } from './entities/MemberNpc';
import { ZoneRenderer, type BoardSpot } from './systems/ZoneRenderer';
import { InteractionSystem } from './systems/InteractionSystem';
import { paintFurniture } from './art/furniture';

/**
 * The office. Reads everything from the Zustand store (single source of truth) via subscribe;
 * never fetches. User intents go out through gameBus. The floor plan comes from the snapshot's
 * computed layout and is rebuilt when it changes (new desk, new department).
 */
export class OfficeScene extends Phaser.Scene {
  private player!: Player;
  private zones!: ZoneRenderer;
  private interaction!: InteractionSystem;
  private obstacles!: Phaser.Physics.Arcade.StaticGroup;
  private npcs = new Map<string, MemberNpc>();
  private boardSpots: BoardSpot[] = [];
  private layoutSig = '';
  private unsubscribe: (() => void) | null = null;
  private following = true;
  private lastReport = 0;

  constructor() {
    super('OfficeScene');
  }

  create(): void {
    paintFurniture(this);
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.obstacles = this.physics.add.staticGroup();
    this.zones = new ZoneRenderer(this, this.obstacles);
    this.interaction = new InteractionSystem(this);

    const state = useOfficeStore.getState();
    const spawn = state.layout.spawn;
    this.player = new Player(this, spawn.x * T + T / 2, spawn.y * T + T / 2);
    this.physics.add.collider(this.player.sprite, this.obstacles);

    const cam = this.cameras.main;
    cam.setZoom(CAMERA_ZOOM);
    cam.startFollow(this.player.sprite, true, 0.12, 0.12);
    if (this.renderer.type === Phaser.WEBGL) cam.postFX?.addVignette(0.5, 0.5, 0.95, 0.22);

    this.applyLayout(state);
    this.syncMembers(state.members);
    this.zones.setHighlight(state.unitFilter);
    this.applyDimming(state);

    this.unsubscribe = useOfficeStore.subscribe((s, prev) => this.onStore(s, prev));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.unsubscribe?.());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.unsubscribe?.());
  }

  private onStore(s: OfficeState, prev: OfficeState): void {
    if (s.units !== prev.units || s.layout !== prev.layout) this.applyLayout(s);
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

  /** Rebuild the static office only when the floor plan really changed. */
  private applyLayout(s: OfficeState): void {
    const units = Object.values(s.units);
    const sig = JSON.stringify([
      s.layout,
      units.map((u) => [u.id, u.name, u.color, u.zoneX, u.zoneY, u.zoneW, u.zoneH]),
    ]);
    if (sig === this.layoutSig) return;
    this.layoutSig = sig;
    const { mapW, mapH } = s.layout as RoomSnapshot['layout'];
    this.physics.world.setBounds(0, 0, mapW * T, mapH * T);
    this.cameras.main.setBounds(-T * 4, -T * 2, (mapW + 8) * T, (mapH + 4) * T);
    this.boardSpots = this.zones.build(s.layout, units);
    this.refreshTargets();
  }

  private syncMembers(members: Record<string, MemberDto>): void {
    for (const [id, npc] of this.npcs) {
      const m = members[id];
      // Gone, or moved by a relayout → rebuilt below.
      if (!m || m.deskX !== npc.deskX || m.deskY !== npc.deskY) {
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

  override update(time: number, delta: number): void {
    const s = useOfficeStore.getState();
    const locked = selectControlsLocked(s);
    this.player.update(locked, delta);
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
