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

/** The default export of `src/games/<id>/index.ts`. */
export interface Game {
  /** Name of the folder; also the address (`#id`) and the key of the save. */
  id: string;
  /** Place on the overview, smallest first. */
  order: number;
  title: string;
  /** One sentence for the overview. */
  about: string;
  /** Paints the picture on the overview card. */
  cover(ctx: CanvasRenderingContext2D, w: number, h: number): void;
  /** Starts the game inside `root` and returns how to stop it. */
  mount(root: HTMLElement, app: App): () => void;
}
