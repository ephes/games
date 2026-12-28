import { describe, expect, it } from 'vitest';
import { fresh, parse, Store } from '../src/core/save.ts';

const disk = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v)
  };
};

describe('save', () => {
  it('survives damaged data', () => {
    for (const raw of [null, '', '{', '[]', '7', 'null', '{"rows":"x"}'])
      expect(parse(raw)).toEqual(fresh());
    const s = parse(
      '{"rows":[7,0,99,"3",7,4],"upTo":12,"facts":{"6x7":{"box":99,"right":1,"wrong":0},"x":1,"2x2":{"box":-1}}}'
    );
    expect(s.rows).toEqual([4, 7]);
    expect(s.upTo).toBe(12);
    expect(s.facts).toEqual({ '6x7': { box: 5, right: 1, wrong: 0 } });
  });

  it('keeps what a second tab has saved', () => {
    const d = disk();
    const one = new Store(d);
    const two = new Store(d);
    one.answered('6x7', true, {});
    two.change(s => (s.rows = [6]));
    one.answered('6x8', true, {});
    expect(one.now.rows).toEqual([6]);
    expect(Object.keys(new Store(d).now.facts)).toEqual(['6x7', '6x8']);
  });

  it('plays on when nothing can be stored', () => {
    const s = new Store({
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      }
    });
    s.answered('6x7', true, {});
    s.answered('6x7', true, {});
    expect(s.now.facts['6x7']!.right).toBe(2);
  });
});
