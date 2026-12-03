import type Phaser from 'phaser';
import { paint } from './pixel';

const OUT = '#141821';

/** All static textures (floors, walls, furniture, decor). Painted once per game. */
export function paintFurniture(scene: Phaser.Scene): void {
  // ── floors (16×16 = one tile) ──────────────────────────────────────────────
  paint(scene, 'floor-wood', 16, 16, (px) => {
    px(0, 0, 16, 16, '#4a3a2e');
    for (let row = 0; row < 4; row++) {
      const y = row * 4;
      px(0, y, 16, 1, '#3d2f25');
      px(0, y + 1, 16, 1, '#54422f');
      const seam = (row * 7 + 3) % 16;
      px(seam, y, 1, 4, '#3d2f25');
    }
    px(3, 6, 2, 1, '#57452f');
    px(11, 13, 3, 1, '#57452f');
  });
  // Light, neutral carpet: tinted with the department color.
  paint(scene, 'carpet', 16, 16, (px) => {
    px(0, 0, 16, 16, '#d8d8d8');
    for (let i = 0; i < 16; i += 4)
      for (let j = (i / 4) % 2 ? 2 : 0; j < 16; j += 4) px(j, i, 1, 1, '#c4c4c4');
    px(0, 15, 16, 1, '#cbcbcb');
  });
  paint(scene, 'lobby-floor', 16, 16, (px) => {
    px(0, 0, 16, 16, '#3a3f4c');
    px(0, 0, 8, 8, '#414756');
    px(8, 8, 8, 8, '#414756');
    px(0, 0, 16, 1, '#323743');
    px(0, 0, 1, 16, '#323743');
  });

  // ── walls ─────────────────────────────────────────────────────────────────
  paint(scene, 'wall-cap', 16, 16, (px) => {
    px(0, 0, 16, 16, '#23283a');
    px(0, 0, 16, 2, '#2d3349');
    px(0, 14, 16, 2, '#1b1f2d');
  });
  paint(scene, 'wall-face', 16, 16, (px) => {
    px(0, 0, 16, 16, '#4d5670');
    px(0, 0, 16, 1, '#5d6883');
    for (let y = 3; y < 13; y += 5) px(0, y, 16, 1, '#465068');
    px(0, 13, 16, 3, '#2f3546'); // baseboard
    px(0, 13, 16, 1, '#3a4256');
  });
  paint(scene, 'wall-window', 16, 16, (px) => {
    px(0, 0, 16, 16, '#4d5670');
    px(0, 13, 16, 3, '#2f3546');
    px(2, 1, 12, 11, OUT);
    px(3, 2, 10, 9, '#1b3156');
    px(3, 2, 10, 3, '#25457a');
    px(5, 7, 1, 1, '#f6d77a'); // city lights
    px(9, 5, 1, 1, '#f6d77a');
    px(11, 9, 1, 1, '#9fd3ff');
    px(4, 9, 2, 2, '#16243f');
    px(7, 8, 2, 3, '#16243f');
    px(10, 10, 3, 1, '#16243f');
    px(8, 2, 1, 9, '#3d4660'); // mullion
    px(3, 6, 10, 1, '#3d4660');
    px(2, 12, 12, 1, '#646f8c'); // sill
  });

  // ── desk set ──────────────────────────────────────────────────────────────
  paint(scene, 'desk', 32, 21, (px) => {
    px(0, 2, 32, 15, OUT);
    px(1, 3, 30, 10, '#9b6a3c');
    px(1, 3, 30, 1, '#b47f4c');
    px(1, 12, 30, 1, '#87592f');
    px(1, 13, 30, 3, '#6a4524'); // front face
    px(2, 16, 2, 5, OUT); // legs
    px(28, 16, 2, 5, OUT);
    px(12, 14, 8, 1, '#4f331b'); // drawer handle line
  });
  paint(scene, 'monitor', 16, 13, (px) => {
    px(0, 0, 16, 10, OUT);
    px(1, 1, 14, 8, '#0b0f17');
    px(6, 10, 4, 2, '#2b3240');
    px(4, 12, 8, 1, '#2b3240');
  });
  paint(scene, 'keyboard', 10, 3, (px) => {
    px(0, 0, 10, 3, '#2b3240');
    px(1, 1, 8, 1, '#a9b4c4');
  });
  paint(scene, 'mug', 4, 4, (px) => {
    px(0, 0, 3, 4, '#e8ecf2');
    px(3, 1, 1, 2, '#e8ecf2');
    px(0, 0, 3, 1, '#6b3f22');
  });
  paint(scene, 'chair', 14, 14, (px) => {
    px(1, 0, 12, 9, OUT);
    px(2, 1, 10, 7, '#3b4458');
    px(2, 1, 10, 1, '#4d5872');
    px(0, 8, 14, 3, OUT);
    px(1, 8, 12, 2, '#2f3646');
    px(6, 11, 2, 2, OUT);
    px(2, 13, 10, 1, OUT);
  });

  // ── decor ─────────────────────────────────────────────────────────────────
  paint(scene, 'plant', 12, 18, (px) => {
    px(3, 12, 6, 6, OUT);
    px(4, 12, 4, 5, '#b4532a');
    px(4, 12, 4, 1, '#cf6a3a');
    const leaf = (x: number, y: number, c: string) => px(x, y, 2, 3, c);
    leaf(5, 2, '#2f9e55');
    leaf(2, 4, '#257f45');
    leaf(8, 4, '#257f45');
    leaf(4, 6, '#3dbb67');
    leaf(7, 6, '#2f9e55');
    leaf(1, 8, '#2f9e55');
    leaf(9, 8, '#3dbb67');
    leaf(5, 9, '#257f45');
    px(6, 0, 1, 2, '#3dbb67');
  });
  paint(scene, 'bookshelf', 16, 22, (px) => {
    px(0, 0, 16, 22, OUT);
    px(1, 1, 14, 20, '#6a4524');
    const books = ['#e25555', '#4a7fe0', '#e9c046', '#45b36b', '#8b67e0', '#eef1f5', '#ef8a3a'];
    for (let s = 0; s < 3; s++) {
      const y = 2 + s * 6;
      px(1, y + 5, 14, 1, '#4f331b');
      let x = 2;
      for (let b = 0; x < 14; b++) {
        const w = 1 + ((b + s) % 2);
        px(
          x,
          y + ((b + s) % 3 === 0 ? 1 : 0),
          w,
          5 - ((b + s) % 3 === 0 ? 1 : 0),
          books[(b + s * 2) % books.length]!,
        );
        x += w + (b % 3 === 2 ? 1 : 0);
      }
    }
  });
  paint(scene, 'whiteboard', 32, 18, (px) => {
    px(0, 0, 32, 14, OUT);
    px(1, 1, 30, 12, '#f4f6f9');
    px(1, 1, 30, 1, '#ffffff');
    px(3, 4, 10, 1, '#94a3b8');
    px(3, 7, 7, 1, '#94a3b8');
    px(2, 14, 28, 1, '#8a94a6'); // tray
    px(4, 14, 2, 3, OUT);
    px(26, 14, 2, 3, OUT);
  });
  paint(scene, 'sofa', 44, 20, (px) => {
    px(0, 0, 44, 18, OUT);
    px(1, 1, 42, 8, '#5b4a8a');
    px(1, 1, 42, 1, '#6e5ca3');
    px(1, 9, 42, 6, '#6e5ca3');
    px(1, 9, 42, 1, '#8170b8');
    px(0, 3, 4, 13, OUT);
    px(40, 3, 4, 13, OUT);
    px(1, 4, 2, 11, '#4d3e78');
    px(41, 4, 2, 11, '#4d3e78');
    px(21, 9, 1, 6, '#5b4a8a');
    px(3, 18, 2, 2, OUT);
    px(39, 18, 2, 2, OUT);
  });
  paint(scene, 'coffee-table', 24, 12, (px) => {
    px(0, 0, 24, 8, OUT);
    px(1, 1, 22, 5, '#9b6a3c');
    px(1, 1, 22, 1, '#b47f4c');
    px(2, 8, 2, 4, OUT);
    px(20, 8, 2, 4, OUT);
    px(5, 2, 4, 3, '#e8ecf2'); // magazine
    px(15, 2, 3, 3, '#e8ecf2'); // cup
    px(15, 2, 3, 1, '#6b3f22');
  });
  paint(scene, 'water-cooler', 12, 26, (px) => {
    px(2, 0, 8, 10, OUT);
    px(3, 1, 6, 8, '#7cc4ef');
    px(4, 2, 2, 5, '#b8e2fb');
    px(1, 10, 10, 16, OUT);
    px(2, 11, 8, 14, '#e5e9ef');
    px(3, 14, 2, 2, '#e25555');
    px(7, 14, 2, 2, '#4a7fe0');
  });
  paint(scene, 'coffee-machine', 14, 18, (px) => {
    px(0, 0, 14, 18, OUT);
    px(1, 1, 12, 16, '#3d4a5c');
    px(2, 2, 10, 4, '#1f2733');
    px(3, 3, 2, 1, '#45b36b');
    px(4, 9, 6, 6, '#141821');
    px(6, 12, 2, 3, '#e8ecf2');
  });
  paint(scene, 'lamp', 8, 30, (px) => {
    px(0, 0, 8, 6, OUT);
    px(1, 1, 6, 4, '#f6d77a');
    px(3, 6, 2, 22, OUT);
    px(1, 28, 6, 2, OUT);
  });
  paint(scene, 'rug', 16, 16, (px) => {
    px(0, 0, 16, 16, '#7a3b3b');
    px(1, 1, 14, 14, '#8f4848');
    px(3, 3, 10, 10, '#a35656');
    px(5, 5, 6, 6, '#8f4848');
  });
  paint(scene, 'shadow', 16, 6, (px, ctx) => {
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(8, 3, 7, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    void px;
  });
  paint(scene, 'bubble', 14, 13, (px) => {
    px(1, 0, 12, 10, OUT);
    px(0, 1, 14, 8, OUT);
    px(1, 1, 12, 8, '#ffffff');
    px(2, 1, 10, 1, '#ffffff');
    px(4, 10, 3, 1, OUT);
    px(5, 10, 1, 1, '#ffffff');
    px(5, 11, 2, 1, OUT);
  });
  paint(scene, 'glow', 32, 32, (px, ctx) => {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    void px;
  });
}
