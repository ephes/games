import type { Page } from 'playwright';
import { elsewhere, saved } from '../../../tools/play.ts';

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  const go = p.locator('.go').first();
  // Another tab starts again and then climbs up; nothing of that is lost here.
  await elsewhere(p, 'popcorn', { floor: 0 });
  if ((await go.innerText()) !== 'Los geht’s')
    return 'the title does not follow another tab';
  await elsewhere(p, 'popcorn', { floor: 21, mistakes: 2 }, false);
  await go.click();
  const way = (await saved(p, 'popcorn')) as {
    floor?: number;
    mistakes?: number;
  };
  if (way.floor !== 21 || way.mistakes !== 2)
    return 'going on has thrown away the way of another tab';
  // Turned in the middle of a task, the plates stay below it and in sight.
  const { width, height } = p.viewportSize()!;
  for (const size of [
    { width: height, height: width },
    { width, height }
  ]) {
    await p.setViewportSize(size);
    await p.waitForFunction(`popcorn.view.w === innerWidth`, null, {
      polling: 20
    });
    const hidden = await p.evaluate<boolean>(`(() => {
      const { view: v } = popcorn;
      const c = popcorn.climb();
      const top = p => v.h - (p.y - v.low) * v.u - v.top;
      return c.plates.some(p => p.y > c.base && top(p) < v.u);
    })()`);
    if (hidden) return `no plates to be seen at ${size.width} pixels`;
  }
  await p.evaluate(`(() => {
      for (let n = 0; n < 60 * 300 && !popcorn.climb().done; n++) {
        const c = popcorn.climb();
        if (c.flying) c.aim = c.candy.find(s => !s.gone && s.y > c.y)?.x ?? 5;
        else if (!c.picked) {
          const p = c.plates.find(p => !p.broken && p.y > c.base && p.value === c.task.result);
          if (p) c.pick(Math.round((p.x - 1.75) / 3.25));
        }
        pump(1);
      }
    })()`);
  // The moon counts at once, also for a child that leaves during the party.
  if (width > 1000) await p.evaluate(`pump(60 * 4)`);
  else if (width > 500) await p.keyboard.press('Escape');
  else await p.evaluate(`location.hash = ''`);
  if (width > 500) await p.getByText('Du bist auf dem Mond!').waitFor();
  else await p.locator('#app.overview').waitFor();
  const s = (await saved(p, 'popcorn')) as
    { moons?: number; friends?: number[] } | undefined;
  if (s?.moons !== 1) return 'did not reach the moon';
  if (!s.friends?.[23]) return 'no friend came along';
  if (width <= 500) return '';
  // Meanwhile another tab is on its way up again.
  await elsewhere(p, 'popcorn', { floor: 9 }, false);
  await go.dispatchEvent('click');
  const { floor } = (await saved(p, 'popcorn')) as { floor?: number };
  return floor === 9 ? '' : 'the result has thrown away the way of another tab';
}
