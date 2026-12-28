import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5275 },
  build: { outDir: 'dist', assetsDir: 'bundle', target: 'es2022' },
  test: {
    environment: 'node',
    testTimeout: 10000,
    include: ['tests/**/*.test.ts', 'src/games/**/*.test.ts']
  }
});
