/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// GitHub Pages phục vụ repo tại /geostable/ ; landing ở gốc, web app ở /app/
export default defineConfig({
  base: process.env.BASE_PATH ?? '/geostable/',
  plugins: [react()],
  resolve: { alias: { '@': resolve(__dirname, 'src') } },
  build: {
    outDir: 'dist',
    // Hỗ trợ Safari/iOS cũ (iOS 14+)
    target: ['es2019', 'safari14'],
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        app: resolve(__dirname, 'app/index.html'),
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
