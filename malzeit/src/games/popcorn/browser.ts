import type { Page } from 'playwright';
import { saved } from '../../../tools/play.ts';

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  await p.locator('.go').first().click();
  await p.evaluate(`(() => {
      for (let n = 0; n < 60 * 600 && !document.querySelector('.panel'); n++) {
        const c = popcorn.climb();
        const plate = c.settled && c.pads.find(p => !p.broken && p.answer === c.task.result);
        if (plate) {
          c.aim = plate.x;
          if (Math.abs(c.x - plate.x) < 1) c.jump();
        } else {
          const reach = c.y + Math.max(0, c.vy) ** 2 / 50 - 0.15;
          const step = c.pads
            .filter(p => !p.broken && p.answer === undefined && p.y < reach && p.y > c.y - 6)
            .sort((a, b) => b.y - a.y)[0];
          if (step) c.aim = step.kind === 'ground' ? c.x : c.at(step);
        }
        pump(1);
      }
    })()`);
  const s = (await saved(p, 'popcorn')) as { moons?: number } | undefined;
  return s?.moons === 1 ? '' : 'did not reach the moon';
}
