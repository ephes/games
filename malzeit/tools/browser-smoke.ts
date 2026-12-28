import { type BrowserContextOptions, chromium, type Page } from 'playwright';
import { createServer } from 'vite';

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
  phone: { viewport: { width: 360, height: 640 }, hasTouch: true },
  sideways: { viewport: { width: 740, height: 360 }, hasTouch: true },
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
    let queue: FrameRequestCallback[] = [];
    let now = 1000;
    window.requestAnimationFrame = f => queue.push(f);
    Object.assign(window, {
      pump: (n: number) => {
        for (let i = 0; i < n; i++) {
          now += 1000 / 60;
          const due = queue;
          queue = [];
          for (const f of due) f(now);
        }
      }
    });
  });
  await page.goto(`${url}#${id}`);
  await page.locator('h1').first().waitFor();
  return page;
}
async function fits(page: Page, name: string): Promise<void> {
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('body, .panel, .panel *, .quizcard *')]
      .filter(
        e =>
          e.getBoundingClientRect().right > innerWidth + 1 ||
          e.scrollWidth > innerWidth + 1
      )
      .map(e => `${e.tagName}.${e.className}`)
  );
  if (wide.length) problems.push(`${name}: too wide: ${wide.join(', ')}`);
}
const saved = (page: Page, id: string): Promise<unknown> =>
  page.evaluate(
    id => JSON.parse(localStorage.getItem('malzeit') ?? '{}').games?.[id],
    id
  );

/** What happens in each game after its first button. */
const PLAY: Record<string, (p: Page) => Promise<string>> = {
  async kloss(p) {
    await p.evaluate(`pump(60 * 8)`);
    const far = await p.evaluate<number>(`kloss.run().dist`);
    return far > 20 ? '' : `only got ${far} m far`;
  },
  async garten(p) {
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
    await fits(p, 'garten');
    for (const k of String(n)) await p.keyboard.press(k);
    await p.locator('.numpad').waitFor({ state: 'detached', timeout: 15000 });
    const s = (await saved(p, 'garten')) as { harvests?: number } | undefined;
    return s?.harvests === 1 ? '' : 'the harvest was not saved';
  },
  async popcorn(p) {
    await p.evaluate(`(() => {
      for (let n = 0; n < 60 * 600 && !document.querySelector('.panel'); n++) {
        const c = popcorn.climb();
        const plate = c.settled && c.pads.find(p => !p.broken && p.answer === c.task.result);
        if (plate) {
          c.aim = plate.x;
          if (Math.abs(c.x - plate.x) < 1) c.jump();
        } else {
          const reach = c.y + Math.max(0, c.vy) ** 2 / 50 - 0.15;
          const step = c.pads
            .filter(p => !p.broken && p.answer === undefined && p.y < reach && p.y > c.y - 6)
            .sort((a, b) => b.y - a.y)[0];
          if (step) c.aim = step.kind === 'ground' ? c.x : c.at(step);
        }
        pump(1);
      }
    })()`);
    const s = (await saved(p, 'popcorn')) as { moons?: number } | undefined;
    return s?.moons === 1 ? '' : 'did not reach the moon';
  },
  async kruemel(p) {
    await p.evaluate(`(() => {
      for (let n = 0; n < 40 && !document.querySelector('.panel'); n++) {
        const r = kruemel.raid();
        const to = r.carrying ? { x: 10, y: 23.8 } : r.biscuits.find(b => b.value === r.task.result);
        r.x = to.x;
        r.y = to.y;
        pump(3);
      }
    })()`);
    const s = (await saved(p, 'kruemel')) as { stars?: number[] } | undefined;
    return s?.stars?.[0] === 3 ? '' : 'the blanket was not finished';
  },
  async eieruhr(p) {
    // Three seconds of getting ready first.
    await p.evaluate(`pump(60 * 4)`);
    for (let i = 0; i < 5; i++) {
      const n = await p.evaluate<number>(`eieruhr.quiz().task.result`);
      for (const k of String(n)) await p.keyboard.press(k);
      await p.evaluate(`pump(30)`);
    }
    await fits(p, 'eieruhr');
    await p.evaluate(`pump(60 * 101)`);
    const s = (await saved(p, 'eieruhr')) as { best?: number } | undefined;
    return s?.best === 5 ? '' : `counted ${s?.best} instead of 5`;
  }
};

try {
  const first = await open('overview', 'phone');
  const ids = await first.evaluate(() =>
    [...document.querySelectorAll<HTMLAnchorElement>('.card')].map(a =>
      a.hash.slice(1)
    )
  );
  await fits(first, 'overview');
  if (ids.join() !== Object.keys(PLAY).join())
    problems.push(`games without a check: ${ids.join()}`);

  await Promise.all(
    ids.map(async id => {
      for (const screen of Object.keys(SCREENS)) {
        const page = await open(id, screen, id);
        await page.evaluate(`pump(30)`);
        await fits(page, `${id} (${screen})`);
        if (id !== 'garten') await page.locator('.go').first().click();
        const trouble = await PLAY[id]!(page);
        if (trouble) problems.push(`${id} (${screen}): ${trouble}`);
        await fits(page, `${id} (${screen})`);
        await page.context().close();
      }
    })
  );
} finally {
  await browser.close();
  await server.close();
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else console.log('All games start, play and save.');
