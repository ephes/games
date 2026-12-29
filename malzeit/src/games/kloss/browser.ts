import type { Page } from 'playwright';

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  await p.locator('.go').first().click();
  // Three right plates, each touched where it is seen, make a giant.
  for (let n = 1; n <= 3; n++) {
    await p.evaluate(
      `for (let i = 0; i < 1500 && !kloss.run().gate; i++) { kloss.run().safe = 1; pump(1); } pump(2)`
    );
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
  await p.evaluate(`pump(60 * 6)`);
  const [stage, toppled] = await p.evaluate<[number, number]>(
    `[kloss.run().stage, kloss.run().toppled]`
  );
  return stage === 1 && toppled > 30
    ? ''
    : `giant toppled ${toppled}, reached table ${stage}`;
}
