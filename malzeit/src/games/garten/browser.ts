import type { Page } from 'playwright';
import { fits, saved } from '../../../tools/play.ts';

const pump = (p: Page, n: number): Promise<unknown> => p.evaluate(`pump(${n})`);
const type = async (p: Page, n: number): Promise<void> => {
  for (const k of String(n)) await p.keyboard.press(k);
};

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  // The first bed is thirsty: the cloud with the result rains on it.
  const wait = await p.evaluate<number>(`garten.garden().beds[0].ripe`);
  await p
    .locator('.cloud')
    .getByText(String(await p.evaluate(`garten.thirst().task.result`)), {
      exact: true
    })
    .dispatchEvent('click');
  if ((await p.evaluate<number>(`garten.garden().beds[0].ripe`)) >= wait)
    return 'the cloud did not help';
  await pump(p, 60);

  // Gather it.
  const n = await p.evaluate<number>(`(() => {
      garten.change(g => void (g.beds[0].ripe = 1));
      const { a, b } = garten.garden().beds[0];
      return a * b;
    })()`);
  await pump(p, 60);
  await p.keyboard.press('1');
  await p.locator('.numpad').waitFor();
  await fits(p);
  await type(p, n);
  await p.locator('.numpad').waitFor({ state: 'detached' });
  await pump(p, 30);

  // Sow a giant and pull it out, with one mistake.
  await p.evaluate(`garten.change(g => void (g.seeds = 6))`);
  await p.keyboard.press('1');
  await p.locator('.panelwrap .choice').first().click();
  await p.evaluate(`garten.change(g => void (g.beds[0].ripe = 1))`);
  await pump(p, 60);
  await p.keyboard.press('1');
  for (let i = 0; i < 4; i++) {
    await p.locator('.numpad:not(.off)').waitFor();
    const [a, b] = (await p.locator('.ask').innerText())
      .split('=')[0]!
      .split('·')
      .map(Number) as [number, number];
    if (i === 1) {
      await type(p, a * b + 1);
      await p.keyboard.press('Enter');
      await fits(p);
    }
    await type(p, a * b);
    await pump(p, 240);
  }
  await p.getByText('In den Garten').waitFor();
  await fits(p);
  await p.keyboard.press('Escape');
  const s = (await saved(p, 'garten')) as
    { harvests?: number; giants?: { radies?: number } } | undefined;
  return s?.harvests === 2 && s.giants?.radies ? '' : 'the giant was not saved';
}
