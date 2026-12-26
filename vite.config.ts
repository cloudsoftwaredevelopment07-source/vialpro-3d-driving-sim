import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const THREE_ROOT = path.resolve(__dirname, 'node_modules/three');

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ['three'],
    alias: [
      {
        find: /^three$/,
        replacement: path.join(THREE_ROOT, 'build/three.module.js'),
      },
      {
        find: /^three\/(.*)$/,
        replacement: `${THREE_ROOT}/$1`,
      },
    ],
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1100,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/') ||
            id.includes('/node_modules/use-sync-external-store/')
          ) {
            return 'react-vendor';
          }
          if (
            id.includes('/node_modules/framer-motion/') ||
            id.includes('/node_modules/lucide-react/') ||
            id.includes('/node_modules/zustand/') ||
            id.includes('/node_modules/dexie/')
          ) {
            return 'ui-vendor';
          }
          if (
            id.includes('/node_modules/three/') ||
            id.includes('/node_modules/@react-three/') ||
            id.includes('/node_modules/@dimforge/rapier3d-compat/') ||
            id.includes('/node_modules/three-stdlib/') ||
            id.includes('/node_modules/troika-') ||
            id.includes('/node_modules/camera-controls/') ||
            id.includes('/node_modules/maath/') ||
            id.includes('/node_modules/meshline/')
          ) {
            return 'three-vendor';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/__tests__/setup.ts'],
    include: ['src/__tests__/**/*.test.{ts,tsx}'],
    css: false,
    server: {
      deps: {
        inline: ['three', '@react-three/fiber', '@react-three/drei', '@react-three/rapier'],
      },
    },
  },
});
