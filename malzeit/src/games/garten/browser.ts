import type { Page } from 'playwright';
import { fits, saved } from '../../../tools/play.ts';

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  // Sow the first bed, let it ripen at once and gather it.
  await p.keyboard.press('1');
  await p.locator('.panelwrap .choice').first().click();
  const n = await p.evaluate<number>(`(() => {
      garten.change(g => void (g.beds[0].ripe = 1));
      const { a, b } = garten.garden().beds[0];
      return a * b;
    })()`);
  await p.keyboard.press('1');
  await p.locator('.numpad').waitFor();
  await fits(p);
  for (const k of String(n)) await p.keyboard.press(k);
  // An Enter out of habit does not skip the feast.
  await p.keyboard.press('Enter');
  if (!(await p.locator('.feast').count())) return 'the feast was skipped';
  await p.locator('.numpad').waitFor({ state: 'detached', timeout: 15000 });
  const s = (await saved(p, 'garten')) as { harvests?: number } | undefined;
  return s?.harvests === 1 ? '' : 'the harvest was not saved';
}
