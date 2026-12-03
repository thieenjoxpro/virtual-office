import Phaser from 'phaser';

/** 1 art pixel = ART world units (tile = 32 world units = 16 art pixels). Images use setScale(ART). */
export const ART = 2;

export type Px = (x: number, y: number, w: number, h: number, color: string) => void;

/**
 * Paints a small pixel-art texture once (procedural art — no external assets).
 * `px(x, y, w, h, color)` fills art pixels; returns the texture key.
 */
export function paint(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (px: Px, ctx: CanvasRenderingContext2D) => void,
): string {
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return key;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  const px: Px = (x, y, ww, hh, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, ww, hh);
  };
  draw(px, ctx);
  tex.refresh();
  return key;
}

/** Deterministic 32-bit hash (FNV-1a) — picks looks from avatar keys. */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const pick = <T>(list: readonly T[], n: number): T => list[n % list.length]!;

/** Mix two #rrggbb colors (t = 0 → a, 1 → b), returns 0xRRGGBB. */
export function mix(a: string, b: string, t: number): number {
  const ca = Phaser.Display.Color.HexStringToColor(a);
  const cb = Phaser.Display.Color.HexStringToColor(b);
  const c = (x: number, y: number) => Math.round(x + (y - x) * t);
  return (c(ca.red, cb.red) << 16) | (c(ca.green, cb.green) << 8) | c(ca.blue, cb.blue);
}

/** Crisp UI text inside a pixel-art scene (texts keep linear filtering). */
export function uiText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  style: Phaser.Types.GameObjects.Text.TextStyle,
): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, text, {
    fontFamily: '"Segoe UI", system-ui, sans-serif',
    resolution: 3,
    ...style,
  });
  t.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return t;
}
