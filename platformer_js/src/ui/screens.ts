import type { Audio } from '../core/audio.ts';
import { getLang, setLang, type TextKey, tr, trMaybe } from '../core/i18n.ts';
import type { SaveData } from '../core/save.ts';
import { Renderer } from '../render/renderer.ts';
import type { LevelData } from '../sim/types.ts';

export const clock = (ticks: number): string => {
  const tenths = Math.round(ticks / 6);
  const m = Math.floor(tenths / 600);
  const rest = ((tenths % 600) / 10).toFixed(1).padStart(4, '0');
  return `${m}:${getLang() === 'de' ? rest.replace('.', ',') : rest}`;
};
export const total = (l: LevelData, type: 'Spark' | 'Firefly'): number =>
  l.entities.filter(e => e.type === type).length;

type Child = Node | string;
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...children);
  return e;
}

export function flies(
  found: number,
  count: number,
  size: number
): HTMLCanvasElement[] {
  return Array.from({ length: count }, (_, i) => {
    const c = Renderer.icon('firefly', size, Math.min(3, devicePixelRatio));
    if (!(found & (1 << i))) c.classList.add('gone');
    return c;
  });
}

const LANTERN = (
  lit: boolean
): string => `<svg viewBox="0 0 52 76" aria-hidden="true">
  <path d="M26 76V48" stroke="#4a426e" stroke-width="6" stroke-linecap="round"/>
  <path d="M14 48 9 20h34l-5 28z" fill="${lit ? '#ffe9a6' : '#39406e'}"/>
  ${lit ? '<path d="M26 22c2 7 7 9 7 15a7 7 0 0 1-14 0c0-6 5-8 7-15z" fill="#ff8a2e"/><path d="M26 31c1 3 3 4 3 7a3 3 0 0 1-6 0c0-3 2-4 3-7z" fill="#fff6c8"/>' : ''}
  <path d="M5 21Q22 14 26 2q4 12 21 19z" fill="#6a5f96"/><rect x="11" y="46" width="30" height="5" rx="2" fill="#6a5f96"/></svg>`;

export interface Actions {
  start(index: number): void;
  title(): void;
  map(): void;
  resume(): void;
  save(): void;
  erase(): void;
}

/** Menus as ordinary HTML: readable, scalable and usable with a keyboard. */
export class Screens {
  private root: HTMLElement;
  private stages: LevelData[];
  private save: SaveData;
  private audio: Audio;
  private act: Actions;
  /** What Escape does on the current screen. */
  onBack: (() => void) | null = null;
  /** Builds the current screen again if it shows progress. */
  refresh: (() => void) | null = null;

  constructor(
    root: HTMLElement,
    stages: LevelData[],
    save: SaveData,
    audio: Audio,
    act: Actions
  ) {
    this.root = root;
    this.stages = stages;
    this.save = save;
    this.audio = audio;
    this.act = act;
    root.addEventListener('keydown', e => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[
        e.key
      ];
      if (!step || (e.target as HTMLElement).matches('input')) {
        if (!step || e.key === 'ArrowLeft' || e.key === 'ArrowRight') return;
      }
      e.preventDefault();
      this.move(step);
    });
  }

  get open(): boolean {
    return this.root.childElementCount > 0;
  }

  move(step: number): void {
    const all = [
      ...this.root.querySelectorAll<HTMLElement>('button:not(:disabled), input')
    ];
    if (!all.length) return;
    const i = all.indexOf(document.activeElement as HTMLElement);
    all[(i + step + all.length) % all.length]!.focus();
  }
  /** Left and right on a gamepad: change a slider or move on. */
  side(step: number): void {
    const a = document.activeElement;
    if (a instanceof HTMLInputElement && this.root.contains(a)) {
      if (step > 0) a.stepUp();
      else a.stepDown();
      a.dispatchEvent(new Event('input'));
    } else this.move(step);
  }
  press(): void {
    const a = document.activeElement;
    if (a instanceof HTMLInputElement) return;
    if (a instanceof HTMLButtonElement && this.root.contains(a)) a.click();
    else this.move(1);
  }

  close(): void {
    this.root.replaceChildren();
    this.root.className = '';
    this.onBack = null;
    this.refresh = null;
  }

  private show(
    cls: string,
    back: (() => void) | null,
    ...children: Child[]
  ): void {
    const wide = cls.includes('map-screen');
    this.root.className = cls;
    this.root.replaceChildren(el('div', wide ? 'wide' : '', ...children));
    this.root.scrollTop = 0;
    this.onBack = back;
    this.refresh = null;
    this.root
      .querySelector<HTMLElement>('.main')
      ?.focus({ preventScroll: true });
  }

  private button(
    text: TextKey,
    action: () => void,
    main = false
  ): HTMLButtonElement {
    const b = el('button', main ? 'main' : '', tr(text));
    b.type = 'button';
    b.onclick = () => {
      this.audio.unlock();
      this.audio.click();
      action();
    };
    return b;
  }

  unlocked(i: number): boolean {
    return i === 0 || !!this.save.stages[this.stages[i - 1]!.id]?.done;
  }
  /** Progress may have been erased since the button was made. */
  private go(i: number): void {
    if (this.unlocked(i)) this.act.start(i);
    else this.act.map();
  }
  private nextStage(): number {
    const i = this.stages.findIndex(s => !this.save.stages[s.id]?.done);
    return i < 0 ? 0 : i;
  }

  title(): void {
    const started = Object.keys(this.save.stages).length > 0;
    this.show(
      'title',
      null,
      el('h1', '', 'Lampenfieber'),
      el('p', 'lead', tr('tagline')),
      el(
        'div',
        'menu',
        this.button(
          started ? 'resume' : 'play',
          () => this.act.start(this.nextStage()),
          true
        ),
        ...(started ? [this.button('stages', () => this.act.map())] : []),
        this.button('settings', () => this.settings(() => this.title()))
      ),
      ...this.tips()
    );
    this.refresh = () => this.title();
  }

  private tips(): Node[] {
    if (!matchMedia('(pointer: coarse)').matches)
      return [el('p', 'small', tr('keys'))];
    // Safari on the iPhone has no other way to hide its bars.
    const full =
      /iPhone/.test(navigator.userAgent) &&
      !matchMedia('(display-mode: standalone), (display-mode: fullscreen)')
        .matches;
    return [
      el('p', 'small upright', tr('turn')),
      ...(full ? [el('p', 'small sideways', tr('homescreen'))] : [])
    ];
  }

  map(): void {
    const next = this.nextStage();
    const list = el('div', 'map');
    this.stages.forEach((s, i) => {
      const r = this.save.stages[s.id];
      const b = el('button', r?.done ? 'lit' : '');
      if (i === next) b.classList.add('main');
      b.type = 'button';
      b.disabled = !this.unlocked(i);
      b.innerHTML = LANTERN(!!r?.done);
      const info = el('small', '');
      if (r?.done) info.append(...flies(r.fireflies, total(s, 'Firefly'), 16));
      b.append(el('span', '', trMaybe(`name.${s.id}`)), info);
      if (r?.done) b.append(el('small', '', clock(r.best)));
      b.onclick = () => {
        this.audio.unlock();
        this.audio.click();
        this.go(i);
      };
      list.append(b);
    });
    this.show(
      'dim map-screen',
      () => this.act.title(),
      el('h2', '', tr('stages')),
      list,
      el(
        'div',
        'menu',
        this.button('back', () => this.act.title())
      )
    );
    this.refresh = () => this.map();
  }

  pause(index: number): void {
    this.show(
      'dim',
      () => this.act.resume(),
      el('h2', '', tr('pause')),
      el(
        'div',
        'menu',
        this.button('goOn', () => this.act.resume(), true),
        this.button('retry', () => this.go(index)),
        this.button('settings', () => this.settings(() => this.pause(index))),
        this.button('quit', () => this.act.map())
      )
    );
  }

  cleared(
    index: number,
    run: { ticks: number; sparks: number; fireflies: number; outs: number },
    best: boolean
  ): void {
    const s = this.stages[index]!;
    const last = index === this.stages.length - 1;
    const row = (k: TextKey, ...v: Child[]): Node[] => [
      el('dt', '', tr(k)),
      el('dd', '', ...v)
    ];
    const n = total(s, 'Firefly');
    this.show(
      'dim',
      () => this.act.map(),
      el('h2', '', tr('cleared')),
      el(
        'dl',
        'score',
        ...row('time', clock(run.ticks) + (best ? ` (${tr('best')})` : '')),
        ...(total(s, 'Spark')
          ? row('sparks', `${run.sparks} / ${total(s, 'Spark')}`)
          : []),
        ...(n ? row('fireflies', ...flies(run.fireflies, n, 24)) : []),
        ...row('outs', run.outs ? `${run.outs} ×` : tr('never'))
      ),
      el(
        'div',
        'menu',
        last
          ? this.button('stages', () => this.act.map(), true)
          : this.button('next', () => this.go(index + 1), true),
        this.button('again', () => this.go(index)),
        ...(last ? [] : [this.button('stages', () => this.act.map())])
      )
    );
  }

  settings(back: () => void): void {
    const s = this.save.settings;
    const again = (): void => {
      this.act.save();
      const i = [...this.root.querySelectorAll('button, input')].indexOf(
        document.activeElement!
      );
      this.settings(back);
      this.root.querySelectorAll<HTMLElement>('button, input')[i]?.focus();
    };
    const range = (k: 'music' | 'sound'): Node => {
      const i = el('input');
      i.type = 'range';
      i.min = '0';
      i.max = '10';
      i.value = String(s[k]);
      i.oninput = () => {
        s[k] = Number(i.value);
        this.audio.unlock();
        this.act.save();
        if (k === 'sound') this.audio.click();
      };
      return el('label', '', tr(k), i);
    };
    const toggle = (k: 'shake' | 'flashes' | 'assist'): Node => {
      const b = this.button(s[k] ? 'on' : 'off', () => {
        s[k] = !s[k];
        again();
      });
      b.setAttribute('aria-pressed', String(s[k]));
      b.setAttribute('aria-label', `${tr(k)}: ${tr(s[k] ? 'on' : 'off')}`);
      return el('div', 'row', tr(k), b);
    };
    const lang = this.button('language', () => {
      s.lang = getLang() === 'de' ? 'en' : 'de';
      setLang(s.lang);
      again();
    });
    lang.textContent = getLang() === 'de' ? 'Deutsch' : 'English';
    let sure = false;
    const erase = this.button('erase', () => {
      if (sure) {
        this.act.erase();
        return;
      }
      sure = true;
      erase.textContent = tr('eraseSure');
    });
    this.show(
      'dim',
      back,
      el('h2', '', tr('settings')),
      el(
        'div',
        'set',
        range('music'),
        range('sound'),
        toggle('shake'),
        toggle('flashes'),
        el('div', 'row', tr('language'), lang),
        toggle('assist'),
        el('p', 'small', tr('assistNote'))
      ),
      el(
        'div',
        'menu',
        this.button('back', back, true),
        ...(Object.keys(this.save.stages).length ? [erase] : [])
      )
    );
  }
}
