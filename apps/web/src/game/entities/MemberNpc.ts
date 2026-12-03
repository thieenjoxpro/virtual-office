import Phaser from 'phaser';
import type { MemberDto } from '@vo/shared';
import { STATUS_VISUALS, visualKey, type VisualKey } from '../../lib/statusVisuals';
import { COLORS, T, TEXT_RESOLUTION } from '../constants';

/**
 * A member's workstation: desk (2×1 tiles at deskX/deskY, solid), monitor, chair below the desk
 * and a simple seated character whose look is driven entirely by STATUS_VISUALS.
 */
export class MemberNpc {
  readonly memberId: string;
  /** Interaction point (the character's position). */
  readonly x: number;
  readonly y: number;

  private readonly scene: Phaser.Scene;
  private readonly desk: Phaser.GameObjects.Rectangle;
  private readonly monitor: Phaser.GameObjects.Rectangle;
  private readonly person: Phaser.GameObjects.Container;
  private readonly glow: Phaser.GameObjects.Rectangle;
  private readonly icon: Phaser.GameObjects.Text;
  private readonly label: Phaser.GameObjects.Text;
  private readonly chair: Phaser.GameObjects.Rectangle;
  private readonly stand: Phaser.GameObjects.Rectangle;
  private readonly obstacles: Phaser.Physics.Arcade.StaticGroup;
  private tweens: Phaser.Tweens.Tween[] = [];
  private blinkTimer: Phaser.Time.TimerEvent | null = null;
  private current: VisualKey | null = null;
  private dimmed = false;

  constructor(scene: Phaser.Scene, member: MemberDto, obstacles: Phaser.Physics.Arcade.StaticGroup) {
    this.scene = scene;
    this.obstacles = obstacles;
    this.memberId = member.id;
    const deskLeft = member.deskX * T;
    const deskTop = member.deskY * T;
    const cx = deskLeft + T; // desk is 2 tiles wide
    this.x = cx;
    this.y = deskTop + T + T / 2;

    this.desk = scene.add
      .rectangle(deskLeft + 4, deskTop + 6, 2 * T - 8, T - 10, COLORS.desk)
      .setOrigin(0)
      .setStrokeStyle(2, COLORS.deskEdge)
      .setDepth(5);
    obstacles.add(this.desk);
    this.stand = scene.add.rectangle(cx, deskTop + 10, 24, 4, COLORS.monitorFrame).setDepth(6);
    this.monitor = scene.add
      .rectangle(cx, deskTop + 2, 26, 14, 0x000000)
      .setStrokeStyle(2, COLORS.monitorFrame)
      .setDepth(7);

    this.chair = scene.add.rectangle(cx, this.y + 4, 22, 18, COLORS.chair).setDepth(8);

    const isAgent = member.kind === 'AI_AGENT';
    const body = scene.add.rectangle(0, 4, 20, 14, isAgent ? COLORS.agentBody : COLORS.humanBody);
    const head = isAgent
      ? scene.add.rectangle(0, -8, 14, 12, COLORS.robotHead).setStrokeStyle(1, 0x64748b)
      : scene.add.circle(0, -8, 7, COLORS.skin);
    this.person = scene.add.container(cx, this.y, [body, head]).setDepth(9);

    this.glow = scene.add
      .rectangle(cx, this.y - 2, 30, 32)
      .setStrokeStyle(3, 0xfacc15)
      .setDepth(10);
    this.glow.isFilled = false;

    this.icon = scene.add
      .text(cx + 14, this.y - 22, '', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
        resolution: TEXT_RESOLUTION,
        stroke: '#0f172a',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(12);

    this.label = scene.add
      .text(cx, deskTop - 10, member.name, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '11px',
        color: '#f1f5f9',
        backgroundColor: 'rgba(15,23,42,0.75)',
        padding: { x: 4, y: 1 },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5, 1)
      .setDepth(11);

    this.update(member);
  }

  update(member: MemberDto): void {
    const n = member.openSessions.length;
    // Parallel agents (Orca / worktrees): show how many sessions run at this desk.
    this.label.setText(n > 1 ? `${member.name} ×${n}` : member.name);
    this.applyVisual(visualKey(member.activeSession?.status));
  }

  setDimmed(dimmed: boolean): void {
    if (dimmed === this.dimmed) return;
    this.dimmed = dimmed;
    const key = this.current;
    this.current = null;
    if (key) this.applyVisual(key);
  }

  private clearAnimations(): void {
    this.tweens.forEach((t) => t.remove());
    this.tweens = [];
    this.blinkTimer?.remove();
    this.blinkTimer = null;
    this.person.setX(this.x);
    this.icon.setY(this.y - 22).setAlpha(1);
    this.glow.setAlpha(1);
  }

  /** The only place that maps a status visual onto game objects. Swap for sprites here. */
  private applyVisual(key: VisualKey): void {
    if (key === this.current) return;
    this.current = key;
    this.clearAnimations();
    const v = STATUS_VISUALS[key];
    const dim = this.dimmed ? 0.3 : 1;

    this.monitor.setFillStyle(v.monitor ?? 0x000000);
    if (v.monitorBlink !== undefined) {
      let on = false;
      this.blinkTimer = this.scene.time.addEvent({
        delay: 350,
        loop: true,
        callback: () => {
          on = !on;
          this.monitor.setFillStyle(on ? v.monitorBlink! : v.monitor!);
        },
      });
    }

    this.person.setVisible(v.seated).setAlpha(v.npcAlpha * dim);
    this.chair.setAlpha(dim);
    this.desk.setAlpha(dim);
    this.monitor.setAlpha(dim);
    this.label.setAlpha(Math.max(dim, 0.5));

    this.icon
      .setVisible(v.seated && !!v.icon)
      .setText(v.icon ?? '')
      .setColor(v.iconColor ?? '#fff');
    this.icon.setAlpha(dim);
    if (v.iconAnim === 'blink') {
      this.tweens.push(
        this.scene.tweens.add({ targets: this.icon, alpha: 0.2, duration: 500, yoyo: true, repeat: -1 }),
      );
    } else if (v.iconAnim === 'bounce') {
      this.tweens.push(
        this.scene.tweens.add({
          targets: this.icon,
          y: this.y - 30,
          duration: 300,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeOut',
        }),
      );
    }

    this.glow.setVisible(v.seated && v.glow !== null);
    if (v.glow !== null) {
      this.glow.setStrokeStyle(3, v.glow);
      this.tweens.push(
        this.scene.tweens.add({ targets: this.glow, alpha: 0.25, duration: 600, yoyo: true, repeat: -1 }),
      );
    }

    if (v.typing && v.seated) {
      this.tweens.push(
        this.scene.tweens.add({
          targets: this.person,
          x: this.x + 1.5,
          duration: 90,
          yoyo: true,
          repeat: -1,
        }),
      );
    }
  }

  destroy(): void {
    this.clearAnimations();
    this.obstacles.remove(this.desk, true, true);
    [this.monitor, this.stand, this.person, this.glow, this.icon, this.label, this.chair].forEach((o) =>
      o.destroy(),
    );
  }
}
