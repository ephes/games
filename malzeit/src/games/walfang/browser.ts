import type { Page } from 'playwright';
import { elsewhere, saved } from '../../../tools/play.ts';

type Phase = [phase: string, harpoon: string];
const phase = (p: Page): Promise<Phase> =>
  p.evaluate<Phase>(`[walfang.voyage().phase, walfang.voyage().harpoon]`);
/** Clicks in the middle of a whale with the right or a wrong number. */
const aim = (p: Page, right: boolean): Promise<{ x: number; y: number }> =>
  p.evaluate(`(() => {
    const v = walfang.voyage();
    const i = v.whales.findIndex(w => (w.value === v.task.result) === ${right});
    const { x, y } = walfang.view.place(i);
    return { x, y: y - 20 };
  })()`);

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  const { width, height } = p.viewportSize()!;
  const act = p.locator('.act');
  await p.getByText('Ab 8 Jahren').waitFor();
  await p.locator('.panel .go').click();
  if (await act.isVisible()) return 'sets sail without a ship';
  for (const ware of ['ship', 'harpooner', 'boat'])
    await p.locator(`[data-ware=${ware}]`).click();
  const own = (await saved(p, 'walfang')) as { coins: number };
  if (own.coins !== 0) return `${own.coins} coins are left`;
  // Everything on deck stays on the screen and below the task.
  const top = await p.evaluate<number>(
    `document.querySelector('.deck').getBoundingClientRect().top`
  );
  if (top < height * 0.3) return 'the shop covers the pier';
  await act.click();
  await p.keyboard.down('ArrowRight');
  await p.evaluate(`pump(60 * 5)`);
  await p.keyboard.up('ArrowRight');
  if ((await phase(p))[0] !== 'sight') return 'no whale in sight';
  // On the computer with the mouse, elsewhere with the button.
  const mouse = width > 1000;
  const ship = { x: width * 0.36, y: height * 0.66 };
  if (mouse) await p.mouse.click(ship.x, ship.y);
  else await act.click();
  await p.evaluate(`pump(70)`);
  if ((await phase(p))[0] !== 'ready') return 'the boat is not in the water';
  if (mouse) await p.mouse.click(ship.x, ship.y);
  else await act.click();
  await p.evaluate(`pump(80)`);
  for (let n = 0; n < 3; n++) {
    if ((await phase(p)).join() !== 'hunt,empty') return 'not in the boat';
    if (mouse) await p.mouse.click(width / 2, height / 2, { button: 'right' });
    else await act.click();
    await p.evaluate(`pump(60)`);
    if (n === 0) {
      const { x, y } = await aim(p, false);
      await p.mouse.click(x, y);
      await p.evaluate(`pump(60)`);
      if ((await phase(p))[1] !== 'bounced') return 'a wrong whale is hit';
      if (!(await p.locator('.question.learn').isVisible()))
        return 'the solution is not shown';
      await p.evaluate(`pump(150)`);
    }
    const { x, y } = await aim(p, true);
    await p.mouse.click(x, y);
    await p.evaluate(`pump(160)`);
  }
  await p.locator('.harbour').click();
  await p.evaluate(`pump(60 * 6)`);
  const s = (await saved(p, 'walfang')) as { coins: number; whales: number };
  if (s.whales !== 3) return `${s.whales} whales instead of 3`;
  if (s.coins !== 250) return `${s.coins} coins instead of 250`;
  // Ships of the fleet earn by themselves, and more after an upgrade.
  await elsewhere(p, 'walfang', { coins: 2000 });
  await p.locator('[data-tab=fleet]').click();
  await p.locator('[data-ware=new]').click();
  await p.locator('[data-ware=ship0]').click();
  const bar = await p.evaluate<number>(
    `document.querySelector('.deck').getBoundingClientRect().top`
  );
  if (bar < height * 0.3) return 'the fleet covers the pier';
  await p.evaluate(`pump(60 * 31)`);
  const f = (await saved(p, 'walfang')) as { coins: number };
  if (f.coins !== 300) return `the fleet brought ${f.coins} instead of 300`;
  await elsewhere(p, 'walfang', { coins: 1e6 });
  await p.locator('[data-tab=level]').click();
  await p.locator('[data-ware=level]').click();
  await p.getByText('Willkommen in Level 2').waitFor();
  const l = (await saved(p, 'walfang')) as { coins: number; at: number };
  return l.at === 1 && l.coins === 0 ? '' : 'the second level is not open';
}
