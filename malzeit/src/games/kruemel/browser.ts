import type { Page } from 'playwright';
import { saved } from '../../../tools/play.ts';

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  await p.locator('.go').first().click();
  await p.evaluate(`(() => {
      for (let n = 0; n < 400 && !document.querySelector('.panel'); n++) {
        const r = kruemel.raid();
        const to = r.phase === 'big' ? { x: 17, y: 5.8 }
          : r.open ? r.biscuits.find(b => b.value === r.task.result)
          : r.pile.length > 2 || r.left === 0 || r.phase === 'carry' ? { x: 10, y: 23.8 }
          : r;
        r.x = to.x;
        r.y = to.y;
        pump(6);
      }
    })()`);
  const s = (await saved(p, 'kruemel')) as
    { stars?: number[]; tower?: number; things?: number[] } | undefined;
  if (s?.stars?.[0] !== 3) return 'the blanket was not finished';
  if (s.tower !== 3) return 'the pile did not come home as one';
  return s.things?.length === 2 ? '' : 'the cat was not dressed up';
}
