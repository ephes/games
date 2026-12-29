import type { Page } from 'playwright';
import { saved } from '../../../tools/play.ts';

/** Puts the ant with one biscuit into the open and touches the blanket for a
 * moment; tells whether the ant still walks after that. */
const tap = (p: Page, mood: string): Promise<boolean> =>
  p.evaluate(`(() => {
      const r = kruemel.raid();
      Object.assign(r, { x: 6, y: 13, aim: null, dizzy: 0, things: [], biscuits: [] });
      r.pile = [{ value: 1, clean: true }];
      Object.assign(r.cat, { mood: '${mood}', since: 0, x: 17, y: 5.8 });
      r.look = { stir: 9, left: 9, way: 1, speed: 0, rest: 0, still: 0 };
      r.cat.beam = 0.6;
      pump(1);
      const c = document.querySelector('canvas');
      const v = kruemel.view;
      c.setPointerCapture = () => {};
      const send = type => c.dispatchEvent(new PointerEvent(type, {
        pointerId: 7, bubbles: true,
        clientX: (13 - v.left) * v.u, clientY: (15 - v.top) * v.u
      }));
      send('pointerdown');
      pump(4);
      const walked = r.moving;
      send('pointerup');
      pump(4);
      if (!walked) throw new Error('the ant does not follow the finger');
      return r.moving;
    })()`);

/** Biscuits that lie below the task or the hint right after the start. */
const covered = (p: Page): Promise<number> =>
  p.evaluate(`(() => {
      const v = kruemel.view;
      const signs = [...document.querySelectorAll('.question, .note, .count, .round')]
        .map(e => e.getBoundingClientRect());
      return kruemel.raid().biscuits.filter(b => {
        const x = (b.x - v.left) * v.u;
        const y = (b.y - v.top) * v.u;
        return signs.some(s => x + v.u > s.left && x - v.u < s.right &&
          y + v.u * 0.8 > s.top && y - v.u * 0.8 < s.bottom);
      }).length;
    })()`);

/** Played by `npm run test:browser`; returns what went wrong, or ''. */
export async function play(p: Page): Promise<string> {
  const again = async (): Promise<void> => {
    await p.locator('.hud .round').click();
    await p.locator('.panel .quiet').click();
    await p.locator('.go').first().click();
  };
  const wide = await p
    .locator('.places b')
    .evaluateAll(all => all.some(b => b.scrollWidth > b.clientWidth));
  if (wide) return 'the name of a blanket is too long for its button';
  await p.locator('.go').first().click();
  for (let n = 0; n < 8; n++) {
    await p.evaluate(`pump(3)`);
    if (await covered(p)) return 'a biscuit lies below the task';
    await again();
  }
  // A short touch sends the ant on its way, but only while the cat sleeps.
  for (const mood of ['sleeps', 'peeks', 'hunts'])
    if ((await tap(p, mood)) !== (mood === 'sleeps'))
      return `letting go is wrong while the cat ${mood}`;
  await again();
  await p.evaluate(`(() => {
      for (let n = 0; n < 400 && kruemel.raid().phase !== 'parade'; n++) {
        const r = kruemel.raid();
        const to = r.phase === 'big' ? { x: 17, y: 5.8 }
          : r.open ? r.biscuits.find(b => b.value === r.task.result)
          : r.pile.length > 2 || r.left === 0 || r.phase === 'carry' ? { x: 10, y: 23.8 }
          : r;
        r.x = to.x;
        r.y = to.y;
        pump(6);
      }
    })()`);
  type Saved =
    | { stars?: number[]; tower?: number; things?: number[]; colony?: number }
    | undefined;
  // It counts while the ants still march off, and only once.
  const s = (await saved(p, 'kruemel')) as Saved;
  await p.evaluate(`pump(60 * 4)`);
  await p.locator('.panel .stars').waitFor();
  const { colony } = (await saved(p, 'kruemel')) as NonNullable<Saved>;
  if (!s?.colony) return 'the blanket waits for the end of the march';
  if (colony !== s.colony) return 'the ants were counted twice';
  if (s?.stars?.[0] !== 3) return 'the blanket was not finished';
  if (s.tower !== 3) return 'the pile did not come home as one';
  return s.things?.length === 2 ? '' : 'the cat was not dressed up';
}
