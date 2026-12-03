import Phaser from 'phaser';
import type { MemberDto } from '@vo/shared';
import { STATUS_VISUALS, visualKey, type VisualKey } from '../../lib/statusVisuals';
import { T } from '../constants';
import { ART, hash, uiText } from '../art/pixel';
import { lookFor, seatedTexture, type Look } from '../art/characters';
import { depthAt } from '../systems/ZoneRenderer';

/**
 * A workstation: desk (2×1 tiles at deskX/deskY, solid), monitor whose screen shows the status,
 * keyboard, office chair and the person sitting on it (seen from behind). Name plate above.
 * The look is driven entirely by STATUS_VISUALS; the person's appearance by avatarKey.
 */
/** Light icon colors are unreadable on the white bubble: darker ink for those. */
const BUBBLE_INK: Record<string, string> = { '#e2e8f0': '#334155', '#facc15': '#d97706' };

export class MemberNpc {
  readonly memberId: string;
  readonly deskX: number;
  readonly deskY: number;
  /** Interaction point (the chair). */
  readonly x: number;
  readonly y: number;

  private readonly scene: Phaser.Scene;
  private readonly look: Look;
  private readonly parts: Phaser.GameObjects.GameObject[] = [];
  private readonly screen: Phaser.GameObjects.Rectangle;
  private readonly screenGlow: Phaser.GameObjects.Image;
  private readonly person: Phaser.GameObjects.Image;
  private readonly chair: Phaser.GameObjects.Image;
  private readonly aura: Phaser.GameObjects.Image;
  private readonly bubble: Phaser.GameObjects.Container;
  private readonly bubbleText: Phaser.GameObjects.Text;
  private readonly label: Phaser.GameObjects.Text;
  private readonly collider: Phaser.GameObjects.Rectangle;
  private readonly obstacles: Phaser.Physics.Arcade.StaticGroup;
  private tweens: Phaser.Tweens.Tween[] = [];
  private timers: Phaser.Time.TimerEvent[] = [];
  private current: VisualKey | null = null;
  private dimmed = false;

  constructor(scene: Phaser.Scene, member: MemberDto, obstacles: Phaser.Physics.Arcade.StaticGroup) {
    this.scene = scene;
    this.obstacles = obstacles;
    this.memberId = member.id;
    this.deskX = member.deskX;
    this.deskY = member.deskY;
    this.look = lookFor(member.avatarKey, member.kind === 'AI_AGENT');
    const left = member.deskX * T;
    const top = member.deskY * T;
    const cx = left + T;
    this.x = cx;
    this.y = top + T + T / 2;
    const deskBottom = top + 40;

    const add = <O extends Phaser.GameObjects.GameObject>(o: O): O => {
      this.parts.push(o);
      return o;
    };

    add(
      scene.add
        .image(cx, deskBottom + 2, 'shadow')
        .setScale(4, ART)
        .setDepth(depthAt(deskBottom) - 1),
    );
    add(
      scene.add
        .image(left, top - 2, 'desk')
        .setOrigin(0)
        .setScale(ART)
        .setDepth(depthAt(deskBottom)),
    );
    this.collider = scene.add
      .rectangle(left + 4, top + 4, 2 * T - 8, T - 2)
      .setOrigin(0)
      .setVisible(false);
    obstacles.add(this.collider);

    const d = depthAt(deskBottom) + 1;
    add(
      scene.add
        .image(cx, top + 22, 'monitor')
        .setOrigin(0.5, 1)
        .setScale(ART)
        .setDepth(d),
    );
    this.screen = add(scene.add.rectangle(cx, top + 6, 26, 14, 0x0b0f17).setDepth(d + 1));
    this.screenGlow = add(
      scene.add
        .image(cx, top + 6, 'glow')
        .setScale(1.6, 1.1)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0)
        .setDepth(d + 2),
    );
    add(
      scene.add
        .image(cx - 2, top + 26, 'keyboard')
        .setScale(ART)
        .setDepth(d),
    );
    if (hash(member.avatarKey) % 3 === 0)
      add(
        scene.add
          .image(left + 52, top + 22, 'mug')
          .setScale(ART)
          .setDepth(d),
      );
    if (hash(member.avatarKey) % 4 === 1)
      add(
        scene.add
          .image(left + 8, top + 24, 'plant')
          .setScale(1)
          .setOrigin(0.5, 1)
          .setDepth(d),
      );

    const seatY = this.y + 14;
    this.aura = add(
      scene.add
        .image(cx, this.y, 'glow')
        .setScale(2.4)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0)
        .setDepth(depthAt(seatY) - 2),
    );
    this.chair = add(
      scene.add.image(cx, seatY, 'chair').setOrigin(0.5, 1).setScale(ART).setDepth(depthAt(seatY)),
    );
    this.person = add(
      scene.add
        .image(cx, seatY - 6, seatedTexture(scene, this.look, 0))
        .setOrigin(0.5, 1)
        .setScale(ART)
        .setDepth(depthAt(seatY) + 1),
    );
    seatedTexture(scene, this.look, 1);

    // Status bubble above the head.
    const bubbleImg = scene.add.image(0, 0, 'bubble').setScale(ART).setOrigin(0.5, 1);
    this.bubbleText = uiText(scene, 0, -15, '', {
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#0f172a',
    }).setOrigin(0.5);
    this.bubble = add(
      scene.add
        .container(cx + 38, this.y - 30, [bubbleImg, this.bubbleText])
        .setDepth(depthAt(seatY) + 50)
        .setVisible(false),
    );

    this.label = add(
      uiText(scene, cx, top - 6, '', {
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#f8fafc',
        backgroundColor: 'rgba(15,23,42,0.82)',
        padding: { x: 5, y: 2 },
        align: 'center',
      })
        .setOrigin(0.5, 1)
        .setDepth(depthAt(seatY) + 40),
    );

    this.update(member);
  }

  update(member: MemberDto): void {
    const n = member.openSessions.length;
    const title = member.title ? ` · ${member.title}` : '';
    // Parallel agents (Orca / worktrees): show how many sessions run at this desk.
    this.label.setText(`${member.name}${title}${n > 1 ? `  ×${n}` : ''}`);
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
    this.timers.forEach((t) => t.remove());
    this.tweens = [];
    this.timers = [];
    this.person.setX(this.x).setTexture(seatedTexture(this.scene, this.look, 0));
    this.bubble.setY(this.y - 30).setAlpha(1);
    this.aura.setAlpha(0);
    this.screenGlow.setAlpha(0);
  }

  /** The only place that maps a status visual onto game objects. */
  private applyVisual(key: VisualKey): void {
    if (key === this.current) return;
    this.current = key;
    this.clearAnimations();
    const v = STATUS_VISUALS[key];
    const dim = this.dimmed ? 0.35 : 1;

    // Screen
    this.screen.setFillStyle(v.monitor ?? 0x0b0f17);
    if (v.monitor !== null) {
      this.screenGlow.setTint(v.monitor).setAlpha(0.35 * dim);
    }
    if (v.monitorBlink !== undefined) {
      let on = false;
      this.timers.push(
        this.scene.time.addEvent({
          delay: 350,
          loop: true,
          callback: () => {
            on = !on;
            const c = on ? v.monitorBlink! : v.monitor!;
            this.screen.setFillStyle(c);
            this.screenGlow.setTint(c);
          },
        }),
      );
    }

    // Person / chair
    this.person.setVisible(v.seated).setAlpha(v.npcAlpha * dim);
    this.chair.setY(this.y + 14 + (v.seated ? 0 : 6)).setAngle(v.seated ? 0 : -8);
    for (const p of this.parts) {
      if (p === this.person || p === this.aura || p === this.screenGlow || p === this.bubble) continue;
      (p as unknown as Phaser.GameObjects.Components.Alpha).setAlpha?.(
        p === this.label ? Math.max(dim, 0.55) : dim,
      );
    }

    // Typing: alternate arm frames + tiny shake.
    if (v.typing && v.seated) {
      let f: 0 | 1 = 0;
      this.timers.push(
        this.scene.time.addEvent({
          delay: 140,
          loop: true,
          callback: () => {
            f = f === 0 ? 1 : 0;
            this.person.setTexture(seatedTexture(this.scene, this.look, f));
          },
        }),
      );
      this.tweens.push(
        this.scene.tweens.add({ targets: this.person, x: this.x + 1, duration: 90, yoyo: true, repeat: -1 }),
      );
    }

    // Bubble
    const showBubble = v.seated && !!v.icon;
    this.bubble.setVisible(showBubble).setAlpha(dim);
    if (showBubble) {
      this.bubbleText.setText(v.icon!).setColor(BUBBLE_INK[v.iconColor ?? ''] ?? v.iconColor ?? '#0f172a');
      if (v.iconAnim === 'blink') {
        this.tweens.push(
          this.scene.tweens.add({
            targets: this.bubbleText,
            alpha: 0.25,
            duration: 500,
            yoyo: true,
            repeat: -1,
          }),
        );
      } else if (v.iconAnim === 'bounce') {
        this.tweens.push(
          this.scene.tweens.add({
            targets: this.bubble,
            y: this.y - 38,
            duration: 320,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeOut',
          }),
        );
      }
    }

    // Attention aura (waiting for input)
    if (v.glow !== null && v.seated) {
      this.aura.setTint(v.glow).setAlpha(0.55 * dim);
      this.tweens.push(
        this.scene.tweens.add({
          targets: this.aura,
          alpha: 0.15 * dim,
          duration: 650,
          yoyo: true,
          repeat: -1,
        }),
      );
    }
  }

  destroy(): void {
    this.clearAnimations();
    this.obstacles.remove(this.collider, true, true);
    this.parts.forEach((o) => o.destroy());
  }
}
