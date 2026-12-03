import Phaser from 'phaser';
import { INTERACT_RADIUS } from '../constants';
import { gameBus } from '../gameBus';
import { uiText } from '../art/pixel';

export type Interactable =
  { kind: 'member'; id: string; x: number; y: number } | { kind: 'board'; id: string; x: number; y: number };

/** Finds the nearest interactable within INTERACT_RADIUS, shows "E", emits on E. */
export class InteractionSystem {
  private targets: Interactable[] = [];
  private readonly prompt: Phaser.GameObjects.Text;
  private readonly keyE: Phaser.Input.Keyboard.Key;
  private nearest: Interactable | null = null;

  constructor(scene: Phaser.Scene) {
    this.prompt = uiText(scene, 0, 0, '', {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#0f172a',
      backgroundColor: '#facc15',
      padding: { x: 6, y: 2 },
    })
      .setOrigin(0.5, 1)
      .setDepth(100_000)
      .setVisible(false);
    this.keyE = scene.input.keyboard!.addKey('E', false);
  }

  setTargets(targets: Interactable[]): void {
    this.targets = targets;
  }

  update(px: number, py: number, locked: boolean): void {
    let best: Interactable | null = null;
    let bestD = INTERACT_RADIUS;
    if (!locked) {
      for (const t of this.targets) {
        const d = Phaser.Math.Distance.Between(px, py, t.x, t.y);
        if (d <= bestD) {
          best = t;
          bestD = d;
        }
      }
    }
    this.nearest = best;
    this.prompt.setVisible(!!best);
    if (best) {
      this.prompt
        .setText(best.kind === 'member' ? 'E · Xem chi tiết' : 'E · Mở bảng task')
        .setPosition(best.x, best.y - (best.kind === 'member' ? 84 : 52));
    }

    if (best && Phaser.Input.Keyboard.JustDown(this.keyE)) {
      if (best.kind === 'member') gameBus.emit('interact:member', { memberId: best.id });
      else gameBus.emit('interact:board', { unitId: best.id });
    }
  }

  get current(): Interactable | null {
    return this.nearest;
  }
}
