import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  envDir: '../../',
  server: { port: 5173, strictPort: true },
  // Phaser alone is ~1.2 MB minified; it is one cohesive library, so a bigger single chunk is expected.
  build: { chunkSizeWarningLimit: 1600 },
});
