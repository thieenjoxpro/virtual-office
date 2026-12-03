import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { OfficeScene } from './OfficeScene';

/** Mounts the Phaser game once; the scene talks to React only through the store and gameBus. */
export function GameCanvas() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: ref.current,
      backgroundColor: '#0b0e16',
      scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
      physics: { default: 'arcade', arcade: { debug: false } },
      // Pixel art: nearest-neighbour sampling (UI texts opt back into linear, see uiText()).
      pixelArt: true,
      scene: [OfficeScene],
      banner: false,
    });
    return () => game.destroy(true);
  }, []);

  return <div ref={ref} className="absolute inset-0" data-testid="game-canvas" />;
}
