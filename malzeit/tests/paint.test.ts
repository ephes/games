import { expect, it } from 'vitest';
import { type Ctx, label } from '../src/core/paint.ts';

/** What `label` writes when it is as visible as this. */
function written(globalAlpha: number): string[] {
  const texts: string[] = [];
  const c = {
    globalAlpha,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillText: (t: string) => void texts.push(t)
  };
  label(c as unknown as Ctx, '56', 0, 0, 1, '#000');
  return texts;
}

it('writes nothing while it cannot be seen, or WebKit never shows it', () => {
  expect(written(0)).toEqual([]);
  expect(written(0.01)).toEqual(['56']);
});
