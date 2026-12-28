import type { Page } from 'playwright';
import { saved } from '../../../tools/play.ts';

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  await p.locator('.go').first().click();
  await p.evaluate(`(() => {
      for (let n = 0; n < 40 && !document.querySelector('.panel'); n++) {
        const r = kruemel.raid();
        const to = r.carrying ? { x: 10, y: 23.8 } : r.biscuits.find(b => b.value === r.task.result);
        r.x = to.x;
        r.y = to.y;
        pump(3);
      }
    })()`);
  const s = (await saved(p, 'kruemel')) as { stars?: number[] } | undefined;
  return s?.stars?.[0] === 3 ? '' : 'the blanket was not finished';
}
