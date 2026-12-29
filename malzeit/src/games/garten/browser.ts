import type { Page } from 'playwright';
import { fits, saved } from '../../../tools/play.ts';

const pump = (p: Page, n: number): Promise<unknown> => p.evaluate(`pump(${n})`);
const type = async (p: Page, n: number): Promise<void> => {
  for (const k of String(n)) await p.keyboard.press(k);
};
const cloud = async (p: Page): Promise<void> => {
  await p
    .locator('.cloud')
    .getByText(String(await p.evaluate(`garten.thirst().task.result`)), {
      exact: true
    })
    .dispatchEvent('click');
  await pump(p, 90);
};

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  // The first bed is thirsty: the cloud with the result rains on it.
  await cloud(p);
  const [a, b, drops] = await p.evaluate<[number, number, number]>(
    `(({ a, b, drops }) => [a, b, drops])(garten.garden().beds[0])`
  );
  if (drops !== 1) return 'the cloud did not help';

  // Gather it.
  await p.keyboard.press('1');
  await p.locator('.numpad').waitFor();
  await fits(p);
  await type(p, a * b);
  await p.locator('.numpad').waitFor({ state: 'detached' });
  await pump(p, 30);

  // Sow the bigger one of two beds.
  await p.keyboard.press('1');
  await p.locator('.panelwrap .choice').first().click();
  await fits(p);
  await p.locator('.plot').last().click();
  if (!(await p.evaluate(`garten.garden().beds[0]`))) return 'nothing was sown';

  // Sow a giant and pull it out, with one mistake and one break.
  await p.evaluate(`garten.change(g => { g.seeds = 6; g.beds[0] = null; })`);
  await p.keyboard.press('1');
  await p.locator('.panelwrap .choice').first().click();
  await p.evaluate(`garten.change(g => void (g.beds[0].drops = 3))`);
  await pump(p, 60);
  await p.keyboard.press('1');
  let kilos = 0;
  for (let i = 0; i < 4; i++) {
    await p
      .locator('.rope')
      .nth(i % 2)
      .waitFor();
    await fits(p);
    await p.keyboard.press(i % 2 ? '2' : '1');
    const [x, y] = (await p.locator('.ask').innerText())
      .split('=')[0]!
      .split('·')
      .map(Number) as [number, number];
    if (i === 1) {
      await type(p, x * y + 1);
      await p.keyboard.press('Enter');
      await fits(p);
    }
    await type(p, x * y);
    kilos += x * y;
    await pump(p, 240);
    if (i === 2) {
      // The pulls so far are kept.
      await p.keyboard.press('Escape');
      await p.keyboard.press('1');
    }
  }
  await p.getByText('In den Garten').waitFor();
  await fits(p);
  await p.keyboard.press('Escape');

  // The friend who moved in gets what it wishes for.
  await p.evaluate(`garten.change(g => void (g.coins = 80))`);
  await p.getByText('Wiese').click();
  await fits(p);
  await p.locator('.wishcard .pay').click();
  await p.keyboard.press('Escape');
  const s = (await saved(p, 'garten')) as
    | { harvests?: number; giants?: { radies?: number }; wishes?: string[] }
    | undefined;
  if (s?.harvests !== 2 || s.giants?.radies !== kilos)
    return 'the giant was not saved';
  return s.wishes?.[0] === 'maus' ? '' : 'the wish was not granted';
}
