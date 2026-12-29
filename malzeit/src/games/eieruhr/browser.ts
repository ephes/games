import type { Page } from 'playwright';
import { fits, saved } from '../../../tools/play.ts';

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  await p.locator('.go').first().click();
  // Three seconds of getting ready first.
  await fits(p);
  await p.evaluate(`pump(60 * 4)`);
  // The widest task there is; which one comes is left to chance.
  await p.evaluate(`(() => {
      const text = document.querySelector('.ask').firstChild;
      window.shown = text.textContent;
      text.textContent = '12 · 12 = ';
    })()`);
  await fits(p);
  await p.evaluate(
    `document.querySelector('.ask').firstChild.textContent = shown`
  );
  const pad = (name: string): Promise<void> =>
    p
      .locator('.numpad')
      .getByRole('button', { name, exact: true })
      .dispatchEvent('pointerdown');
  for (let i = 0; i < 5; i++) {
    const n = await p.evaluate<number>(`eieruhr.quiz().task.result`);
    if (i === 1) {
      // With the finger, and with a slip that is taken back.
      await pad(n > 9 && n < 20 ? '2' : '1');
      await pad('Löschen');
      for (const k of String(n)) await pad(k);
    } else for (const k of String(n)) await p.keyboard.press(k);
    await p.evaluate(`pump(30)`);
  }
  await fits(p);
  // A mistake: the solution and the own answer side by side, at their widest.
  for (const k of ['9', '9', '9', 'Enter']) await p.keyboard.press(k);
  await p.evaluate(
    `document.querySelector('.ask').firstChild.textContent = '12 · 12 = 144'`
  );
  const tight = await p.evaluate(() => {
    const ask = document.querySelector('.ask.learn')!;
    return ask.scrollWidth > ask.clientWidth;
  });
  if (tight) return 'the solution does not fit';
  // Until the bell, then the party. The record counts before it is over.
  await p.evaluate(`pump(60 * 104)`);
  await p.locator('.quizcard').waitFor({ state: 'hidden' });
  const early = (await saved(p, 'eieruhr')) as { best?: number };
  if (early.best !== 5) return 'the record waits for the end of the party';
  await p.evaluate(`pump(60 * 5)`);
  await p.locator('.hatched').waitFor();
  const s = (await saved(p, 'eieruhr')) as
    { best?: number; chicks?: number } | undefined;
  if (s?.best !== 5 || s.chicks !== 5)
    return `counted ${s?.best} and ${s?.chicks} chicks instead of 5`;
  // A whole table without a mistake, left while everybody dances.
  await p.keyboard.press('Escape');
  await p.locator('.table').first().click();
  for (let i = 0; i < 10; i++) {
    const n = await p.evaluate<number>(`eieruhr.quiz().task.result`);
    for (const k of String(n)) await p.keyboard.press(k);
  }
  await p.evaluate(`pump(10)`);
  await p.evaluate(`location.hash = ''`);
  await p.locator('#app.overview').waitFor();
  const { seals } = (await saved(p, 'eieruhr')) as {
    seals?: Record<string, number>;
  };
  return seals?.[1] === 3 ? '' : 'the seal is lost without the dance';
}
