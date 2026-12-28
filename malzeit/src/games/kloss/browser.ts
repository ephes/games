import type { Page } from 'playwright';

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  await p.locator('.go').first().click();
  await p.evaluate(`pump(60 * 8)`);
  const far = await p.evaluate<number>(`kloss.run().dist`);
  return far > 20 ? '' : `only got ${far} m far`;
}
