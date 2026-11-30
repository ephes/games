/**
 * @module systems/SpriteLoader
 */

import { BOSS_FIREBALL_SHEET } from '../utils/constants.js';

function spriteAbortError() {
  return new DOMException('Sprite load aborted', 'AbortError');
}

/**
 * Manages sprite loading and caching
 */
export class SpriteLoader {
  constructor() {
    this.sprites = new Map();
    // Readiness tracks the published set across replacement attempts.
    this.loaded = false;
    this.loadPromises = [];
    this.requests = new Map();
    this.batch = 0;
    this.batchController = null;
  }

  /**
   * Load a single sprite
   * @param {string} name - Sprite identifier
   * @param {string} path - Path to sprite image
   * @param {Object} [options] - Optional signal and timeoutMs (default 10000)
   * @returns {Promise<Image>} Load promise. A known animation sheet is checked before publication.
   */
  async loadSprite(name, path, options = {}) {
    const { signal } = options;
    if (signal?.aborted) {
      throw spriteAbortError();
    }
    const request = Symbol(name);
    this.requests.set(name, request);
    try {
      const img = await this.loadImage(path, options);
      if (signal?.aborted) {
        throw spriteAbortError();
      }
      if (this.requests.get(name) === request) {
        this.#validateSheet(name, img, this.getAnimationConfig());
        this.sprites.set(name, img);
      }
      return img;
    } finally {
      if (this.requests.get(name) === request) {
        this.requests.delete(name);
      }
    }
  }

  #validateSheet(name, img, animations) {
    if (typeof name !== 'string') {
      return;
    }
    const [kind, state, extra] = name.split('.');
    let sheet;
    if (name === 'boss.fireball') {
      sheet = BOSS_FIREBALL_SHEET;
    } else if (name === 'boss') {
      sheet = animations.boss;
    } else if ((kind === 'player' || kind === 'enemy') && extra === undefined) {
      const config = animations[kind];
      if (Object.hasOwn(config.animations, state)) {
        sheet = config;
      }
    }
    if (!sheet) {
      return;
    }
    const frames = sheet.animations?.[state].frames ?? sheet.frames;
    const width = sheet.frameWidth * frames;
    const height = sheet.frameHeight;
    if (!(img.naturalWidth >= width && img.naturalHeight >= height)) {
      throw new Error(
        `Sprite sheet too small: ${name} needs at least ${width}×${height}`
      );
    }
  }

  /** Load one image with a bounded lifetime and a single cleanup path. */
  loadImage(path, { signal, timeoutMs = 10_000 } = {}) {
    if (signal?.aborted) {
      return Promise.reject(spriteAbortError());
    }
    return new Promise((resolve, reject) => {
      if (
        !Number.isFinite(timeoutMs) ||
        timeoutMs <= 0 ||
        timeoutMs > 2_147_483_647
      ) {
        reject(new Error('Sprite timeout must be between 0 and 2147483647 ms'));
        return;
      }
      const img = new Image();
      let settled = false;
      const finish = (error, releaseSource = false) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        img.onload = null;
        img.onerror = null;
        if (releaseSource) {
          try {
            img.removeAttribute?.('src');
          } catch {
            // Source cleanup is best effort. Preserve the original failure.
          }
        }
        if (error) {
          reject(error);
        } else {
          resolve(img);
        }
      };
      const abort = () => finish(spriteAbortError(), true);
      const timeout = () =>
        finish(new Error(`Sprite load timed out: ${path}`), true);
      const deadline = performance.now() + timeoutMs;
      const timer = setTimeout(timeout, timeoutMs);
      img.onload = () => {
        if (signal?.aborted) {
          abort();
        } else if (performance.now() >= deadline) {
          timeout();
        } else {
          finish();
        }
      };
      img.onerror = () => finish(new Error(`Failed to load sprite: ${path}`));
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) {
        abort();
        return;
      }
      try {
        img.src = path;
      } catch (error) {
        finish(error);
      }
    });
  }

  /**
   * Load all game sprites
   * @param {Object} [options] - Optional signal and per-image timeoutMs (default 10000)
   * @returns {Promise<void>} Resolves when this batch publishes. Rejects on load failure, undersized sheets, cancellation or supersession.
   */
  async loadAll({ signal, timeoutMs = 10_000 } = {}) {
    if (signal?.aborted) {
      throw spriteAbortError();
    }
    this.batchController?.abort();
    const controller = new AbortController();
    this.batchController = controller;
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) {
      abort();
    }
    const batch = ++this.batch;
    const promises = [];
    this.loadPromises = promises;
    const staged = new Map();
    const requests = new Map();
    const load = (name, path) => {
      const request = Symbol(name);
      requests.set(name, request);
      this.requests.set(name, request);
      promises.push(
        this.loadImage(path, { signal: controller.signal, timeoutMs }).then(
          img => staged.set(name, img)
        )
      );
    };

    try {
      // Player sprites
      load('player.idle', 'assets/sprites/pink-man-idle.png');
      load('player.run', 'assets/sprites/pink-man-run.png');
      load('player.jump', 'assets/sprites/pink-man-jump.png');
      load('player.fall', 'assets/sprites/pink-man-fall.png');
      load('player.hit', 'assets/sprites/pink-man-hit.png');

      // Enemy sprites
      load('enemy.run', 'assets/sprites/slime-run.png');
      load('enemy.hit', 'assets/sprites/slime-hit.png');

      // Boss sprite
      load('boss', 'assets/sprites/boss_kobra_64x96-sheet.png');

      // Portal sprite
      load('portal', 'assets/sprites/level_portal_128.png');

      // Boss fireball sprite
      load('boss.fireball', 'assets/sprites/boss-fireball.png');

      await Promise.all(promises);
      if (
        this.batch !== batch ||
        [...requests].some(
          ([name, request]) => this.requests.get(name) !== request
        )
      ) {
        throw new DOMException('Sprite batch superseded', 'AbortError');
      }
      controller.signal.throwIfAborted();
      const animations = this.getAnimationConfig();
      for (const [name, img] of staged) {
        this.#validateSheet(name, img, animations);
      }
      for (const [name, img] of staged) {
        this.sprites.set(name, img);
      }
      this.loaded = true;
    } catch (error) {
      // A synchronous setup failure can precede Promise.all. Observe any
      // started images before aborting them and preserve the setup error.
      void Promise.allSettled(promises);
      throw error;
    } finally {
      controller.abort();
      signal?.removeEventListener('abort', abort);
      for (const [name, request] of requests) {
        if (this.requests.get(name) === request) {
          this.requests.delete(name);
        }
      }
      if (this.batch === batch) {
        this.loadPromises = [];
        this.batchController = null;
      }
    }
  }

  /**
   * Get a loaded sprite
   * @param {string} name - Sprite name
   * @returns {Image|null} Sprite image or null
   */
  getSprite(name) {
    return this.sprites.get(name) || null;
  }

  /**
   * Get animation info for sprites
   * @returns {Object} Animation configurations
   */
  getAnimationConfig() {
    return {
      player: {
        frameWidth: 32,
        frameHeight: 32,
        animations: {
          idle: { frames: 11, fps: 15 },
          run: { frames: 12, fps: 15 },
          jump: { frames: 1, fps: 15 },
          fall: { frames: 1, fps: 15 },
          hit: { frames: 7, fps: 15 }
        }
      },
      enemy: {
        frameWidth: 44,
        frameHeight: 30,
        animations: {
          run: { frames: 10, fps: 15 },
          hit: { frames: 5, fps: 20 }
        }
      },
      boss: {
        frameWidth: 64,
        frameHeight: 96,
        frames: 5,
        fps: 10
      }
    };
  }
}
