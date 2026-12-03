import Phaser from 'phaser';
import { COLORS, PLAYER_SPEED } from '../constants';

type Keys = Record<'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT', Phaser.Input.Keyboard.Key>;

/** The user's avatar: a ringed circle moved with WASD / arrows (Arcade physics). */
export class Player {
  readonly sprite: Phaser.GameObjects.Arc;
  readonly body: Phaser.Physics.Arcade.Body;
  private readonly keys: Keys;
  private readonly facing: Phaser.GameObjects.Arc;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.sprite = scene.add.circle(x, y, 12, COLORS.player).setStrokeStyle(3, COLORS.playerRing).setDepth(20);
    scene.physics.add.existing(this.sprite);
    this.body = this.sprite.body as Phaser.Physics.Arcade.Body;
    this.body.setCircle(12).setCollideWorldBounds(true);
    this.facing = scene.add.circle(x, y + 8, 3, COLORS.playerRing).setDepth(21);
    // enableCapture=false: never swallow keys typed into React inputs.
    this.keys = scene.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT', false) as Keys;
  }

  get x(): number {
    return this.sprite.x;
  }

  get y(): number {
    return this.sprite.y;
  }

  update(locked: boolean): void {
    let vx = 0;
    let vy = 0;
    if (!locked) {
      const k = this.keys;
      vx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
      vy = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    }
    const v = new Phaser.Math.Vector2(vx, vy).normalize().scale(PLAYER_SPEED);
    this.body.setVelocity(v.x, v.y);
    if (vx !== 0 || vy !== 0) this.facing.setData('dir', { vx, vy });
    const dir = (this.facing.getData('dir') as { vx: number; vy: number } | undefined) ?? { vx: 0, vy: 1 };
    const n = new Phaser.Math.Vector2(dir.vx, dir.vy).normalize().scale(8);
    this.facing.setPosition(this.sprite.x + n.x, this.sprite.y + n.y);
  }

  get moving(): boolean {
    return this.body.velocity.lengthSq() > 0;
  }
}
