import type { Page } from 'playwright';
import { fits, saved } from '../../../tools/play.ts';

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  await p.locator('.go').first().click();
  // Three seconds of getting ready first.
  await p.evaluate(`pump(60 * 4)`);
  for (let i = 0; i < 5; i++) {
    const n = await p.evaluate<number>(`eieruhr.quiz().task.result`);
    for (const k of String(n)) await p.keyboard.press(k);
    await p.evaluate(`pump(30)`);
  }
  await fits(p);
  await p.evaluate(`pump(60 * 101)`);
  const s = (await saved(p, 'eieruhr')) as { best?: number } | undefined;
  return s?.best === 5 ? '' : `counted ${s?.best} instead of 5`;
}
