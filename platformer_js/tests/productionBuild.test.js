import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import loaderSource from '../src/systems/SpriteLoader.js?raw';

describe('Production build', () => {
  it('ships every sprite the game loads at runtime', () => {
    const outDir = mkdtempSync(join(tmpdir(), 'platformer-build-'));
    try {
      execFileSync(process.execPath, [
        'node_modules/vite/bin/vite.js',
        'build',
        '--logLevel=error',
        '--emptyOutDir',
        '--outDir',
        outDir
      ]);
      const sprites = [...loaderSource.matchAll(/'(assets\/sprites\/[^']+)'/g)];
      expect(sprites).toHaveLength(10);
      for (const [, path] of sprites) {
        expect(
          readFileSync(join(outDir, path)).equals(readFileSync(path))
        ).toBe(true);
      }
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  }, 60_000);
});
