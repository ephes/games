import type { Page } from 'playwright';
import { elsewhere, fits, saved } from '../../../tools/play.ts';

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

type Beds = { beds?: unknown[]; coins?: number; stock?: { moehre?: number } };
type Facts = Record<string, { right: number; wrong: number } | undefined>;

/** A mistake counts once, and nothing is booked that another tab has changed. */
async function honest(p: Page): Promise<string> {
  const fact = async (key: string): Promise<string> => {
    const f = await p.evaluate<Facts>(
      `JSON.parse(localStorage.getItem('malzeit')).facts`
    );
    return `${f[key]?.right ?? 0}:${f[key]?.wrong ?? 0}`;
  };
  const bed = { crop: 'radies', a: 11, b: 11, drops: 2 };
  await p.evaluate(
    `garten.change(g => { g.beds = [null, null]; g.stock = {}; })`
  );
  await elsewhere(p, 'garten', { beds: [bed, null], coins: 200 });
  await pump(p, 30);
  await p.keyboard.press('1');
  await type(p, 8);
  await p.keyboard.press('Enter');
  if ((await fact('11x11')) !== '0:1') return 'the mistake was not counted';
  // Leaves the game and comes back to the same bed.
  await p.evaluate(`location.hash = ''`);
  await p.locator('#app.overview').waitFor();
  await p.evaluate(`location.hash = 'garten'`);
  await p.locator('#app.garten').waitFor();
  await pump(p, 30);
  await p.keyboard.press('1');
  await p.getByText('Zusammen 121').waitFor();
  await type(p, 8);
  await p.keyboard.press('Enter');
  if ((await fact('11x11')) !== '0:1') return 'one mistake was counted twice';
  await type(p, 121);
  await p.locator('.numpad').waitFor({ state: 'detached' });
  const half = await p.evaluate(`garten.garden().stock.radies`);
  if (half !== 61) return `${half} radishes in spite of the snails`;

  // While a task is open, another tab gathers the bed and sows a new one.
  const other = { crop: 'moehre', a: 9, b: 10, drops: 3 };
  for (const heard of [true, false]) {
    await elsewhere(p, 'garten', { beds: [{ ...bed, a: 2, b: 11 }, null] });
    await pump(p, 30);
    await p.keyboard.press('1');
    await p.locator('.numpad').waitFor();
    const before = await fact('2x11');
    await elsewhere(p, 'garten', { beds: [other, null] }, heard);
    if (!heard) await type(p, 22);
    await p.locator('.numpad').waitFor({ state: 'detached' });
    const s = (await saved(p, 'garten')) as Beds;
    if ((await fact('2x11')) !== before || s.stock?.moehre || !s.beds?.[0])
      return 'gathered what was not on the screen';
  }

  // While a bed is being chosen, another tab has sown there.
  await elsewhere(p, 'garten', { beds: [null, null] });
  await p.keyboard.press('1');
  await p.locator('.panelwrap .choice').first().click();
  await elsewhere(p, 'garten', { beds: [other, null] }, false);
  await p.locator('.plot').first().click();
  await p.getByText('hat sich etwas getan').waitFor();

  // The same in the shop: another tab buys the bed first.
  await elsewhere(p, 'garten', { beds: [null, null], coins: 100 });
  await p.getByRole('button', { name: 'Laden' }).click();
  await elsewhere(p, 'garten', { beds: [null, null, null], coins: 75 }, false);
  await p.locator('.ware .pay').first().click();
  const s = (await saved(p, 'garten')) as Beds;
  if (s.coins !== 75 || s.beds?.length !== 3)
    return 'bought for another price than the one shown';
  if ((await p.locator('.ware .pay').first().innerText()) !== '60 Taler')
    return 'the shop still shows the old price';
  await p.keyboard.press('Escape');
  return '';
}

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
  if (s.wishes?.[0] !== 'maus') return 'the wish was not granted';
  return honest(p);
}
