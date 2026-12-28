import type { Page } from 'playwright';

/** Helpers for `browser.ts` in the folders of the games. */

/** Throws if anything is wider than the screen. */
export async function fits(page: Page): Promise<void> {
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('body, .panel, .panel *, .quizcard *')]
      .filter(
        e =>
          e.getBoundingClientRect().right > innerWidth + 1 ||
          e.scrollWidth > innerWidth + 1
      )
      .map(e => `${e.tagName}.${e.className}`)
  );
  if (wide.length) throw new Error(`too wide: ${wide.join(', ')}`);
}

/** What a game has stored so far. */
export const saved = (page: Page, id: string): Promise<unknown> =>
  page.evaluate(
    id => JSON.parse(localStorage.getItem('malzeit') ?? '{}').games?.[id],
    id
  );
