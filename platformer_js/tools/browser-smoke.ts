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
const problems: string[] = [];

async function open(name: string): Promise<Page> {
  // A context of its own, so that every stage starts without a save.
  const page = await browser.newPage({
    viewport: { width: 640, height: 360 }
  });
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

/** Real key, touch and focus events, and a pretended gamepad. */
async function controls(): Promise<void> {
  const page = await open('Controls');
  const check = (what: string, got: unknown, want: unknown): void => {
    if (JSON.stringify(got) !== JSON.stringify(want))
      problems.push(`Controls: ${what}: ${JSON.stringify(got)}`);
  };
  const pump = (n: number) => page.evaluate(`pump(${n})`);
  const mode = () => page.evaluate('game.debug.mode');
  const flame = () => page.evaluate('game.debug.world.flame.state');
  /** Pixels walked in a third of a second. */
  const walked = () =>
    page.evaluate(`(() => {
      const p = game.debug.world.player;
      const x = p.x;
      pump(20);
      return Math.round(p.x - x);
    })()`) as Promise<number>;
  const moves = async (what: string, want: boolean) =>
    check(what, (await walked()) > 10, want);
  const keys = page.keyboard;

  await page.evaluate(`game.start(0)`);
  await pump(30);
  await keys.down('ArrowRight');
  await keys.down('KeyD');
  await moves('two keys for one direction', true);
  await keys.up('KeyD');
  await moves('one of the two let go', true);

  await keys.press('Escape');
  await pump(5);
  check('escape pauses', await mode(), 'pause');
  await keys.press('Escape');
  await moves('a direction held through the pause', true);
  await keys.up('ArrowRight');
  await pump(30);

  await keys.down('KeyX');
  await pump(2);
  check('flame key throws', await flame(), 'fly');
  await pump(30);
  // Playwright sends a repeat when a key that is down is pressed again.
  await keys.down('KeyX');
  await pump(10);
  check('key repeat does not leap', await flame(), 'hover');
  await keys.up('KeyX');

  await keys.down('ArrowRight');
  await page.evaluate(`dispatchEvent(new Event('blur'))`);
  check('losing focus pauses', await mode(), 'pause');
  await keys.press('Escape');
  await moves('no key is stuck after losing focus', false);
  await keys.up('ArrowRight');

  await page.evaluate(`(() => {
    window.pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
    navigator.getGamepads = () => [window.pad];
    game.start(0);
    pump(30);
  })()`);
  const button = (i: number, on: boolean) =>
    page.evaluate(`pad.buttons[${i}].pressed = ${on}; pump(2)`);
  await page.evaluate('pad.axes[0] = 1');
  await moves('gamepad stick', true);
  await page.evaluate('pad.axes[0] = 0; pump(30)');
  await button(1, true);
  check('gamepad throws', await flame(), 'fly');
  await button(1, false);
  await button(9, true);
  check('gamepad pauses', await mode(), 'pause');
  await button(9, false);
  await button(9, true);
  check('gamepad resumes', await mode(), 'play');
  await button(9, false);
  await page.evaluate('navigator.getGamepads = () => []');

  await page.evaluate('game.input.onTouch(); game.start(0); pump(30)');
  const finger = (el: string, type: string, x: number, y = 0) =>
    page.evaluate(`(() => {
      const el = document.querySelector('[data-touch=${el}]');
      el.setPointerCapture = () => {};
      const r = el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent('${type}', {
        pointerId: 7, pointerType: 'touch', bubbles: true,
        clientX: r.x + r.width / 2 + ${x}, clientY: r.y + r.height / 2 + ${y}
      }));
    })()`);
  await finger('stick', 'pointerdown', 0);
  await finger('stick', 'pointermove', 40);
  await moves('touch stick', true);
  await finger('stick', 'pointercancel', 40);
  await pump(20);
  await moves('a cancelled touch lets go', false);
  await finger('flame', 'pointerdown', 0);
  await finger('flame', 'pointercancel', 0);
  await pump(3);
  check('a cancelled touch does not throw', await flame(), 'held');
  await finger('flame', 'pointerdown', 0);
  await finger('flame', 'pointermove', 0, -40);
  await pump(2);
  check('a swipe throws', await flame(), 'fly');
  check(
    'upwards',
    await page.evaluate(
      'game.debug.world.flame.vy < 0 && !game.debug.world.flame.vx'
    ),
    true
  );
  await page.close();
  console.log('Controls: done');
}

/** Another tab erases the progress while the map or a stage is open. */
async function erased(): Promise<void> {
  const page = await open('Erased');
  const save = (stages: object) =>
    page.evaluate(stages => {
      const newValue = JSON.stringify({ version: 1, stages });
      localStorage.setItem('lampenfieber', newValue);
      dispatchEvent(
        new StorageEvent('storage', { key: 'lampenfieber', newValue })
      );
    }, stages);
  const first = (await page.evaluate(
    `import('/src/levels/index.ts').then(m => m.STAGES[0].id)`
  )) as string;
  const won = { [first]: { done: true, best: 900, sparks: 0, fireflies: 0 } };
  const second = page.locator('.map button').nth(1);
  await save(won);
  await page.locator('.menu button').nth(1).click();
  if (await second.isDisabled())
    problems.push('Erased: the second stage is locked too early');
  await save({});
  if (!(await second.isDisabled()))
    problems.push('Erased: the map still offers the second stage');
  await save(won);
  await second.click();
  await page.evaluate('pump(5)');
  await save({});
  const mode = await page.evaluate('game.debug.mode');
  if (mode !== 'title')
    problems.push(`Erased: a locked stage goes on: ${mode}`);
  await page.close();
  console.log('Erased: done');
}

/** Lightning must not depend on the refresh rate and stops in a pause. */
async function lightning(): Promise<void> {
  const page = await open('Lightning');
  const count = (await page.evaluate(`(async () => {
    const { STAGES } = await import('/src/levels/index.ts');
    game.start(STAGES.findIndex(s => s.theme === 'storm'));
    const bg = game.debug.renderer.background;
    const seen = [];
    const draw = (steps, draws) => {
      bg.nextFlash = 5;
      let n = 0;
      for (let i = 0; i < steps; i++) {
        game.tick(0);
        for (let k = 0; k < draws; k++) game.debug.renderer.draw(1);
        if (bg.flash) n++;
      }
      return n;
    };
    seen.push(draw(60, 1), draw(60, 3));
    game.debug.renderer.fx = { shake: true, flashes: false };
    seen.push(draw(60, 1));
    return seen;
  })()`)) as number[];
  if (String(count) !== '14,14,0') problems.push(`Lightning: ${count}`);
  await page.close();
  console.log('Lightning: done');
}

try {
  // The first visit lets Vite prepare its modules.
  const first = await open('Title');
  const ids: string[] = await first.evaluate(
    `import('/src/levels/index.ts').then(m => m.STAGES.map(s => s.id))`
  );
  await first.evaluate(`pump(60)`);
  await first.getByRole('button').first().waitFor();

  await Promise.all([
    controls(),
    lightning(),
    erased(),
    ...ids.map(async (id, i) => {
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
      await page.reload();
      await page.waitForFunction('window.game');
      if ((await page.getByRole('button').count()) < 3)
        problems.push(`${id}: the progress is not offered after a reload`);
      await page.close();
    })
  ]);
} finally {
  await browser.close();
  await server.close();
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('All stages played to the end.');
