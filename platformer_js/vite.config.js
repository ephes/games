import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

// The game loads assets/ by URL at runtime, so Vite never sees those files.
// Keeping them beside index.html also lets a plain HTTP server run the sources.
const copyRuntimeAssets = {
  name: 'copy-runtime-assets',
  apply: 'build',
  writeBundle({ dir }) {
    cpSync(join(import.meta.dirname, 'assets'), join(dir, 'assets'), {
      recursive: true
    });
  }
};

export default defineConfig({
  base: './',
  plugins: [copyRuntimeAssets],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    rollupOptions: {
      input: {
        main: 'index.html'
      }
    }
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './tests/setup.js',
    coverage: {
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'tests/', '**/*.config.js']
    }
  },
  server: {
    open: true
  }
});
