import type { Page } from 'playwright';
import { saved } from '../../../tools/play.ts';

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  await p.locator('.go').first().click();
  await p.evaluate(`(() => {
      for (let n = 0; n < 60 * 300 && !popcorn.climb().done; n++) {
        const c = popcorn.climb();
        if (c.flying) c.aim = c.candy.find(s => !s.gone && s.y > c.y)?.x ?? 5;
        else if (!c.picked) {
          const p = c.plates.find(p => !p.broken && p.y > c.base && p.value === c.task.result);
          if (p) c.pick(Math.round((p.x - 1.75) / 3.25));
        }
        pump(1);
      }
    })()`);
  // The moon counts at once, also for a child that leaves during the party.
  const width = p.viewportSize()!.width;
  if (width > 1000) await p.evaluate(`pump(60 * 4)`);
  else if (width > 500) await p.keyboard.press('Escape');
  else await p.evaluate(`location.hash = ''`);
  if (width > 500) await p.getByText('Du bist auf dem Mond!').waitFor();
  else await p.locator('#app.overview').waitFor();
  const s = (await saved(p, 'popcorn')) as
    { moons?: number; friends?: number[] } | undefined;
  if (s?.moons !== 1) return 'did not reach the moon';
  return s.friends?.[23] ? '' : 'no friend came along';
}
