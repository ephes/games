import { afterEach, describe, expect, it, vi } from 'vitest';
import { away, loop } from '../src/core/ui.ts';

afterEach(() => vi.unstubAllGlobals());

/** Runs a loop for some seconds on a screen with `hz` pictures per second. */
function run(hz: number, seconds: number, gap = 0): [number, number] {
  let next: FrameRequestCallback = () => {};
  vi.stubGlobal('performance', { now: () => 0 });
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => {
    next = f;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    next = () => {};
  });
  let steps = 0;
  let pictures = 0;
  const stop = loop(
    () => void steps++,
    () => void pictures++
  );
  for (let i = 1; i <= hz * seconds; i++) next(gap + (i * 1000) / hz);
  stop();
  next(1e6);
  return [steps, pictures];
}

describe('the loop', () => {
  for (const hz of [60, 90, 120, 144])
    it(`takes 60 steps and draws 60 pictures a second at ${hz} Hz`, () => {
      const [steps, pictures] = run(hz, 10);
      expect(Math.abs(steps - 600)).toBeLessThanOrEqual(1);
      expect(pictures).toBe(steps);
    });

  it('keeps its speed on a slow screen', () => {
    const [steps, pictures] = run(30, 10);
    expect(Math.abs(steps - 600)).toBeLessThanOrEqual(1);
    expect(pictures).toBe(300);
  });

  it('does not make up for a long break', () => {
    expect(run(60, 1, 60_000)[0]).toBeLessThan(70);
  });
});

describe('away', () => {
  it('tells when the page is hidden or loses the focus, until stopped', () => {
    const page = Object.assign(new EventTarget(), { hidden: false });
    const view = new EventTarget();
    vi.stubGlobal('document', page);
    vi.stubGlobal('addEventListener', view.addEventListener.bind(view));
    vi.stubGlobal('removeEventListener', view.removeEventListener.bind(view));
    const gone = vi.fn();
    const stop = away(gone);
    page.dispatchEvent(new Event('visibilitychange'));
    expect(gone).toHaveBeenCalledTimes(0);
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    view.dispatchEvent(new Event('blur'));
    expect(gone).toHaveBeenCalledTimes(2);
    stop();
    page.dispatchEvent(new Event('visibilitychange'));
    view.dispatchEvent(new Event('blur'));
    expect(gone).toHaveBeenCalledTimes(2);
  });
});
