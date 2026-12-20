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
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          'three-vendor': ['three', '@react-three/fiber', '@react-three/drei'],
          'rapier-vendor': ['@react-three/rapier'],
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
