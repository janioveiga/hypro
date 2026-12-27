import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/node_modules\/(react-dom|react|scheduler)\//.test(id)) return 'react';
          if (/node_modules\/(ajv|ajv-formats)\//.test(id)) return 'schema';
          if (id.includes('/three/build/three.core')) return 'geometry';
          if (id.includes('/node_modules/three/')) return 'three';
          if (id.includes('/node_modules/@google/genai/')) return 'gemini';
          if (/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(id)) return 'motion';
        },
      },
    },
  },
});
