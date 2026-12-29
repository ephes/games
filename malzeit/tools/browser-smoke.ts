import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type BrowserContextOptions, chromium, type Page } from 'playwright';
import { createServer } from 'vite';
import { fits } from './play.ts';

/**
 * Opens every game in a real browser on a phone and on a computer, plays it
 * for a while and checks that results are saved, nothing is wider than the
 * screen, nothing leaves the own server and nothing is logged as an error.
 * Animation frames are driven by hand, so this runs faster than real time.
 */
const server = await createServer({
  server: { port: 0, host: '127.0.0.1', strictPort: false, open: false },
  logLevel: 'error'
});
await server.listen();
const url = server.resolvedUrls!.local[0]!;
const browser = await chromium.launch();
const problems: string[] = [];

const SCREENS: Record<string, BrowserContextOptions> = {
  small: { viewport: { width: 320, height: 568 }, hasTouch: true },
  phone: { viewport: { width: 360, height: 640 }, hasTouch: true },
  sideways: { viewport: { width: 667, height: 360 }, hasTouch: true },
  smallSideways: { viewport: { width: 568, height: 320 }, hasTouch: true },
  computer: { viewport: { width: 1280, height: 800 } }
};

async function open(name: string, screen: string, id = ''): Promise<Page> {
  const page = await browser.newPage(SCREENS[screen]);
  page.setDefaultTimeout(8000);
  const say = (text: string): void =>
    void problems.push(`${name} (${screen}): ${text}`);
  page.on('pageerror', e => say(e.message));
  page.on('console', m => {
    if (m.type() === 'error') say(m.text());
  });
  page.on('request', r => {
    if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url()))
      say(`request to ${r.url()}`);
  });
  await page.addInitScript(() => {
    // Most of the way up is behind it already; the unit tests climb it all.
    localStorage.setItem(
      'malzeit',
      JSON.stringify({ v: 1, games: { popcorn: { floor: 21 } } })
    );
    let queue: { id: number; run: FrameRequestCallback }[] = [];
    let last = 0;
    let now = 1000;
    window.requestAnimationFrame = run => {
      queue.push({ id: ++last, run });
      return last;
    };
    window.cancelAnimationFrame = id => {
      queue = queue.filter(f => f.id !== id);
    };
    Object.assign(window, {
      waiting: () => queue.length,
      pump: (n: number) => {
        for (let i = 0; i < n; i++) {
          now += 1000 / 60;
          const due = queue;
          queue = [];
          for (const f of due) f.run(now);
        }
      }
    });
  });
  await page.goto(`${url}#${id}`);
  await page.locator('h1').first().waitFor();
  return page;
}
type Play = (page: Page) => Promise<string>;

try {
  const only = process.argv.slice(2);
  const ids = readdirSync('src/games').filter(
    id => !id.startsWith('.') && (!only.length || only.includes(id))
  );
  for (const id of only)
    if (!ids.includes(id)) throw new Error(`there is no game "${id}"`);
  const checks = ids.map(async id => {
    const { play } = (await import(
      pathToFileURL(resolve('src/games', id, 'browser.ts')).href
    )) as { play: Play };
    for (const screen of Object.keys(SCREENS)) {
      const page = await open(id, screen, id);
      try {
        await page.evaluate(`pump(30)`);
        await fits(page);
        const trouble = await play(page);
        if (trouble) throw new Error(trouble);
        await fits(page);
      } catch (e) {
        problems.push(`${id} (${screen}): ${(e as Error).message}`);
      }
      await page.context().close();
    }
  });

  // Goes from game to game without a reload: none may leave anything behind,
  // and none may go on while the child is in another window.
  const tour = async (): Promise<void> => {
    const page = await open('tour', 'computer');
    try {
      await fits(page);
      for (const [label, key] of [
        ['Musik', 'music'],
        ['Töne', 'sound']
      ] as const)
        for (const on of [false, true]) {
          await page.getByRole('button', { name: label }).click();
          const kept = await page.evaluate<boolean>(
            `JSON.parse(localStorage.getItem('malzeit')).${key}`
          );
          if (kept !== on) throw new Error(`${label} is not switched ${on}`);
        }
      for (const id of [...ids, ...ids]) {
        await page.locator(`.card[href="#${id}"]`).click();
        await page.locator(`#app.${id}`).waitFor();
        await page.evaluate(`pump(20)`);
        // The garden has no danger and no start button, so it needs no pause.
        const go = page.locator('.panel .go').first();
        if (await go.count()) {
          await go.click();
          await page.evaluate(`pump(240)`);
          if (await page.locator('.panel').count())
            throw new Error(`${id} does not start`);
          await page.evaluate(`dispatchEvent(new Event('blur'))`);
          await page.evaluate(`pump(2)`);
          if (!(await page.locator('.panel').count()))
            throw new Error(`${id} goes on without the focus`);
        }
        await page.evaluate(`location.hash = ''`);
        await page.locator('#app.overview').waitFor();
        if (await page.evaluate(`waiting()`))
          throw new Error(`${id} goes on running after it was left`);
      }
    } catch (e) {
      problems.push(`tour: ${(e as Error).message}`);
    }
  };
  // A bad connection: the font never comes, but the games do.
  const noFont = async (): Promise<void> => {
    const page = await browser.newPage(SCREENS.phone);
    await page.route('**/*.woff2', () => {});
    try {
      await page.goto(url, { waitUntil: 'commit' });
      await page.locator('.card').first().waitFor({ timeout: 15000 });
    } catch {
      problems.push('without the font nothing is shown');
    }
  };
  await Promise.all([...checks, tour(), noFont()]);
} finally {
  await browser.close();
  await server.close();
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else console.log('All games start, play and save.');
