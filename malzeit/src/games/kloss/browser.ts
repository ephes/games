import type { Page } from 'playwright';

/**
 * While a task is open: to the side, then up, then touches in the middle. All
 * that only steers and jumps; full speed needs a touch right on a plate.
 */
async function hops(p: Page): Promise<string> {
  await p.evaluate(
    `for (let i = 0; i < 1500 && !kloss.run().gate; i++) { kloss.run().safe = 1; pump(1); } pump(2)`
  );
  const { width, height } = p.viewportSize()!;
  const [x, y] = [width / 2, height * 0.6];
  const swipe = async (dx: number, dy: number): Promise<void> => {
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + dx, y + dy, { steps: 4 });
    await p.mouse.up();
  };
  const state = (): Promise<[number, boolean, boolean]> =>
    p.evaluate(
      `(() => { pump(6); const r = kloss.run(), s = [r.lane, r.y > 0, !!r.gate?.boost]; pump(50); return s; })()`
    );
  await swipe(60, 0);
  await swipe(0, -60);
  let [lane, up, boost] = await state();
  if (lane !== 1 || !up || boost)
    return `a swipe up after one to the side: lane ${lane}, jump ${up}, full speed ${boost}`;
  // Again and again until the plates are there: one of them comes by.
  for (let n = 1; ; n++) {
    // Beside the plates, wherever they are by now.
    const free = await p.evaluate<number>(`(() => {
      const v = kloss.view;
      for (let y = ${height * 0.47}; y < ${height}; y += 4)
        if (v.plates.every(p => Math.hypot(p.x - ${width / 2}, p.y - y) > p.r * 0.65))
          return y;
    })()`);
    await p.mouse.click(width / 2, free);
    [lane, up, boost] = await state();
    if (boost) return `touch ${n} in the middle: full speed`;
    if (await p.evaluate<boolean>(`!kloss.run().gate`)) {
      // Whatever that plate said, the counting starts now.
      await p.evaluate(`kloss.run().size = 0; pump(60 * 4)`);
      return n > 3 ? '' : 'the plates came too early to try';
    }
    if (lane !== 1 || !up)
      return `touch ${n} in the middle: lane ${lane}, jump ${up}`;
  }
}

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  await p.locator('.go').first().click();
  const wrong = await hops(p);
  if (wrong) return wrong;
  // A long way and many peas push nothing out of the picture.
  const out = await p.evaluate(() => {
    const all = [...document.querySelectorAll('.kloss .hudrow .count')];
    const texts = all.map(e => e.textContent);
    all.forEach((e, i) => (e.textContent = ['999', '9999 m'][i]!));
    const pause = document.querySelector('.hud .round')!;
    const right = pause.getBoundingClientRect().right;
    all.forEach((e, i) => (e.textContent = texts[i]!));
    return right > innerWidth;
  });
  if (out) return 'the pause button is outside';
  // Three right plates, each touched where it is seen, make a giant.
  // The second and third only when they are already where one jumps.
  for (let n = 1; n <= 3; n++) {
    await p.evaluate(
      `for (let i = 0; i < 1500 && !kloss.run().gate; i++) { kloss.run().safe = 1; pump(1); } pump(2)`
    );
    if (n > 1)
      await p.evaluate(`(() => {
        const r = kloss.run();
        r.lane = r.gate.answers.indexOf(r.gate.task.result) === 1 ? 1 : 0;
        while (r.gate.z - r.dist > r.pace * 0.5) pump(1);
      })()`);
    const at = await p.evaluate<{ x: number; y: number }>(
      `(() => { const { answers, task } = kloss.run().gate; return kloss.view.plates[answers.indexOf(task.result)]; })()`
    );
    await p.mouse.click(at.x, at.y);
    if (!(await p.evaluate<boolean>(`kloss.run().gate.boost`)))
      return `plate ${n} did not take the touch`;
    await p.evaluate(`pump(60 * 5)`);
    const size = await p.evaluate<number>(`kloss.run().size`);
    if (size !== n) return `size ${size} after ${n} right answers`;
  }
  if (!(await p.evaluate<boolean>(`kloss.run().giant`)))
    return 'three right answers made no giant';
  await p.evaluate(`pump(60 * 8)`);
  const [stage, toppled] = await p.evaluate<[number, number]>(
    `[kloss.run().stage, kloss.run().toppled]`
  );
  if (stage !== 1 || toppled <= 25)
    return `giant toppled ${toppled}, reached table ${stage}`;
  // Whoever looks elsewhere finds the game waiting; Escape leads back.
  await p.evaluate(`dispatchEvent(new Event('blur'))`);
  const h2 = p.locator('.panel h2');
  if ((await h2.innerText()) !== 'Pause') return 'no pause without the focus';
  await p.keyboard.press('Escape');
  await p.evaluate(
    `const r = kloss.run(); r.items = r.items.filter(i => i.kind === 'pea'); r.hearts = 1; r.safe = 0; r.lose(); pump(200)`
  );
  if (!/rollt|Rekord/.test(await h2.innerText())) return 'no result at the end';
  await p.keyboard.press('Escape');
  return (await p.locator('h1').count()) ? '' : 'Escape did not lead back';
}
