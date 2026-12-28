import type { Audio } from './audio.ts';
import type { Store } from './save.ts';
import type { Trainer } from './tasks.ts';

/** What the overview hands to a game. */
export interface App {
  store: Store;
  audio: Audio;
  /** A fresh round: missed tasks and counts start at zero. */
  trainer(): Trainer;
  /** Back to the overview. */
  exit(): void;
}

export interface Game {
  id: string;
  title: string;
  /** One sentence for the overview. */
  about: string;
  /** Paints the picture on the overview card. */
  cover(ctx: CanvasRenderingContext2D, w: number, h: number): void;
  /** Starts the game inside `root` and returns how to stop it. */
  mount(root: HTMLElement, app: App): () => void;
}
