import Phaser from 'phaser';
import { PLAYER_SPEED } from '../constants';
import { ART, uiText } from '../art/pixel';
import { lookFor, playerTexture, type Facing } from '../art/characters';
import { depthAt } from '../systems/ZoneRenderer';

type Keys = Record<'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT', Phaser.Input.Keyboard.Key>;

const LOOK = { ...lookFor('you-visitor'), shirt: '#0ea5e9', hair: '#1d1916', style: 'short' as const };

/** The user's avatar: a walking pixel character (WASD / arrows, Arcade physics on a small foot box). */
export class Player {
  /** Physics body = the feet. */
  readonly sprite: Phaser.GameObjects.Rectangle;
  readonly body: Phaser.Physics.Arcade.Body;
  private readonly keys: Keys;
  private readonly figure: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly tag: Phaser.GameObjects.Text;
  private facing: Facing = 'down';
  private flip = false;
  private frame: 0 | 1 = 0;
  private stepClock = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    x: number,
    y: number,
  ) {
    for (const f of ['down', 'up', 'side'] as const)
      for (const fr of [0, 1] as const) playerTexture(scene, LOOK, f, fr);
    this.sprite = scene.add.rectangle(x, y, 18, 10).setVisible(false);
    scene.physics.add.existing(this.sprite);
    this.body = this.sprite.body as Phaser.Physics.Arcade.Body;
    this.body.setCollideWorldBounds(true);
    this.shadow = scene.add.image(x, y + 4, 'shadow').setScale(ART);
    this.figure = scene.add
      .image(x, y + 5, playerTexture(scene, LOOK, 'down', 0))
      .setOrigin(0.5, 1)
      .setScale(ART);
    this.tag = uiText(scene, x, y - 44, 'Bạn', {
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#0f172a',
      backgroundColor: '#7dd3fc',
      padding: { x: 4, y: 1 },
    }).setOrigin(0.5, 1);
    // enableCapture=false: never swallow keys typed into React inputs.
    this.keys = scene.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT', false) as Keys;
  }

  get x(): number {
    return this.sprite.x;
  }

  get y(): number {
    return this.sprite.y;
  }

  update(locked: boolean, delta: number): void {
    let vx = 0;
    let vy = 0;
    if (!locked) {
      const k = this.keys;
      vx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
      vy = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    }
    const v = new Phaser.Math.Vector2(vx, vy).normalize().scale(PLAYER_SPEED);
    this.body.setVelocity(v.x, v.y);

    if (vx !== 0 || vy !== 0) {
      if (vy !== 0 && Math.abs(vy) >= Math.abs(vx)) this.facing = vy > 0 ? 'down' : 'up';
      else {
        this.facing = 'side';
        this.flip = vx > 0;
      }
      this.stepClock += delta;
      if (this.stepClock > 150) {
        this.stepClock = 0;
        this.frame = this.frame === 0 ? 1 : 0;
      }
    } else {
      this.frame = 0;
      this.stepClock = 0;
    }

    const { x, y } = this.sprite;
    this.figure
      .setTexture(playerTexture(this.scene, LOOK, this.facing, this.frame))
      .setFlipX(this.facing === 'side' && this.flip)
      .setPosition(x, y + 5)
      .setDepth(depthAt(y + 5));
    this.shadow.setPosition(x, y + 3).setDepth(depthAt(y + 5) - 1);
    this.tag.setPosition(x, y - 44).setDepth(depthAt(y + 5) + 60);
  }

  get moving(): boolean {
    return this.body.velocity.lengthSq() > 0;
  }
}
