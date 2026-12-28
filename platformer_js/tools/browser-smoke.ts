import { chromium, type Page } from 'playwright';
import { createServer } from 'vite';

/**
 * Plays every stage in a real browser with the recorded routes, then checks
 * that the result was saved and that nothing was logged as an error.
 * Animation frames are driven by hand, so this runs faster than real time.
 */
const server = await createServer({
  server: { port: 0, host: '127.0.0.1', open: false },
  logLevel: 'error'
});
await server.listen();
const url = server.resolvedUrls!.local[0]!;
const browser = await chromium.launch();
// One context, so that all pages share the saved progress.
const context = await browser.newContext({
  viewport: { width: 640, height: 360 }
});
const problems: string[] = [];

async function open(name: string): Promise<Page> {
  const page = await context.newPage();
  page.on('pageerror', e => problems.push(`${name}: ${e.message}`));
  page.on('console', m => {
    if (m.type() === 'error') problems.push(`${name}: ${m.text()}`);
  });
  await page.addInitScript(() => {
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
  await page.goto(url);
  await page.waitForFunction('window.game');
  return page;
}

try {
  // The first visit lets Vite prepare its modules.
  const first = await open('Title');
  const ids: string[] = await first.evaluate(
    `import('/src/levels/index.ts').then(m => m.STAGES.map(s => s.id))`
  );
  await first.evaluate(`pump(60)`);
  await first.getByRole('button').first().waitFor();

  await Promise.all(
    ids.map(async (id, i) => {
      const page = await open(id);
      const result = await page.evaluate(`(async () => {
        const { unpackRoute } = await import('/src/core/route.ts');
        const routes = (await import('/src/levels/routes.json')).default;
        const keys = unpackRoute(routes[${JSON.stringify(id)}].route);
        game.start(${i});
        let at = 0;
        game.input.read = () => keys[at++] ?? 0;
        // Hit stops add a few frames; the last stage ends with an epilogue.
        for (let n = 0; n < keys.length + 2400 && game.debug.mode !== 'done'; n += 60) {
          pump(60);
          await new Promise(r => setTimeout(r));
        }
        return game.debug.mode + ' ' + !!JSON.parse(localStorage.lampenfieber).stages[${JSON.stringify(id)}]?.done;
      })()`);
      console.log(`${id}: ${String(result)}`);
      if (result !== 'done true') problems.push(`${id}: ended with ${result}`);
      await page.close();
    })
  );

  await first.reload();
  await first.waitForFunction('window.game');
  const saved: string[] = await first.evaluate(
    `Object.keys(JSON.parse(localStorage.lampenfieber).stages)`
  );
  for (const id of ids)
    if (!saved.includes(id)) problems.push(`${id}: missing in the save`);
  if ((await first.getByRole('button').count()) < 3)
    problems.push('Title: the saved progress is not offered after a reload');
} finally {
  await browser.close();
  await server.close();
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('All stages played to the end.');
