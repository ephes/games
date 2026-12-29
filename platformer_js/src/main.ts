import { Audio } from './core/audio.ts';
import { setLang, systemLang, tr, trMaybe } from './core/i18n.ts';
import { Input } from './core/input.ts';
import { unpackRoute } from './core/route.ts';
import { follow, load, record, store } from './core/save.ts';
import { STAGES } from './levels/index.ts';
import routes from './levels/routes.json';
import { Renderer } from './render/renderer.ts';
import { World } from './sim/world.ts';
import { flies, Screens, total } from './ui/screens.ts';

const $ = <T extends HTMLElement>(id: string): T =>
  document.getElementById(id) as T;
const STEP = 1000 / 60;
/** Ticks the name of a stage stays on screen, less if a hint is waiting. */
const CARD = 170;
const CARD_SHORT = 80;

type Mode = 'title' | 'play' | 'pause' | 'done';

class Game {
  private save = load();
  private audio = new Audio();
  private renderer = new Renderer($('canvas'));
  private input = new Input($('touch'));
  private screens: Screens;
  private mode: Mode = 'title';
  private index = 0;
  private world!: World;
  private demo: number[] = [];
  private demoAt = 0;
  private last = 0;
  private bank = 0;
  /** Counts ticks since the stage began or was won. */
  private clock = 0;
  private fade = 1;
  private hintKey = '';
  private hintOff = 0;
  /** Hint the player walked past while the stage name was showing. */
  private waiting = '';
  private intro = false;
  private best = false;
  private saved = false;
  /** Decides at the moment of winning which ending is shown. */
  private foundAll = false;
  private shownWax = -1;
  private shownSparks = -1;
  private shownFlies = -1;
  private padHeld = 0;

  constructor() {
    const s = this.save.settings;
    setLang(s.lang ?? systemLang());
    this.screens = new Screens($('screen'), STAGES, this.save, this.audio, {
      start: i => this.start(i),
      title: () => this.title(),
      map: () => {
        if (this.mode !== 'title') this.title();
        this.screens.map();
      },
      resume: () => this.resume(),
      save: () => {
        store(this.save);
        this.applySettings();
        this.applyAssist();
      },
      erase: () => {
        this.save.stages = {};
        store(this.save, true);
        this.title();
      }
    });
    this.applySettings();
    follow(this.save, () => {
      this.applySettings();
      // Progress was erased: a stage that is locked now cannot be won.
      const on = this.mode === 'play' || this.mode === 'pause';
      if (on && !this.screens.unlocked(this.index)) this.title();
      else this.screens.refresh?.();
    });
    this.input.onPause = () => this.escape();
    this.input.onTouch = () => {
      if ($('game').classList.contains('touch')) return;
      $('game').classList.add('touch');
      this.layout();
    };
    if (matchMedia('(pointer: coarse)').matches) this.input.onTouch();
    $('pause').onclick = () => this.escape();
    for (const type of ['pointerdown', 'keydown', 'touchend'])
      addEventListener(type, () => this.audio.unlock());
    new ResizeObserver(() => this.layout()).observe($('view'));
    addEventListener('blur', () => this.autoPause());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.autoPause();
    });
    this.title();
    this.layout();
    requestAnimationFrame(t => this.frame(t));
  }

  private applySettings(): void {
    const s = this.save.settings;
    this.audio.volumes(s.music / 10, s.sound / 10);
    this.renderer.fx = { shake: s.shake, flashes: s.flashes };
  }

  private applyAssist(): void {
    const w = this.world;
    const on = this.save.settings.assist;
    if (this.mode === 'title' || w.assist === on) return;
    w.setAssist(on);
    this.shownWax = -1;
    this.showHud();
  }

  private layout(): void {
    const v = $('view');
    const r = v.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(3, devicePixelRatio || 1);
    this.renderer.resize(r.width, r.height, dpr);
    const c = $<HTMLCanvasElement>('canvas');
    const fit = Math.min(r.width / c.width, r.height / c.height);
    c.style.width = `${c.width * fit}px`;
    c.style.height = `${c.height * fit}px`;
  }

  private load(index: number): void {
    this.index = index;
    this.world = new World(
      STAGES[index]!,
      this.save.settings.assist && this.mode === 'play'
    );
    this.renderer.setWorld(this.world, index + 1);
    this.clock = 0;
    this.bank = STEP / 2;
    this.fade = 1;
    this.waiting = '';
    this.saved = false;
    this.intro = false;
    this.setHint('');
  }

  // --- Modes ---------------------------------------------------------------

  title(): void {
    this.mode = 'title';
    this.input.enabled = false;
    this.load(0);
    const known = routes as Record<string, { route: string }>;
    this.demo = unpackRoute(known[STAGES[0]!.id]?.route ?? '');
    this.demoAt = 0;
    $('hud').hidden = true;
    $('touch').hidden = true;
    $('card').className = '';
    this.audio.play('title');
    this.audio.mood(false, 0);
    this.screens.title();
  }

  start(index: number): void {
    this.mode = 'play';
    this.load(index);
    this.screens.close();
    this.input.reset();
    this.input.enabled = true;
    (document.activeElement as HTMLElement | null)?.blur();
    $('hud').hidden = false;
    $('touch').hidden = false;
    $('touch').classList.remove('rest');
    this.shownWax = this.shownSparks = this.shownFlies = -1;
    const s = STAGES[index]!;
    this.audio.play(s.theme);
    this.card(trMaybe(`name.${s.id}`), trMaybe(`intro.${s.id}`));
    this.intro = true;
  }

  private card(title: string, text: string): void {
    const h = document.createElement('h2');
    h.textContent = title;
    const p = document.createElement('p');
    p.textContent = text;
    $('card').replaceChildren(...(title ? [h] : []), p);
    $('card').className = 'show';
  }

  private isPaused(): boolean {
    return this.mode === 'pause';
  }
  private escape(): void {
    if (this.mode === 'play' && !this.world.won) {
      this.mode = 'pause';
      this.endIntro();
      this.input.enabled = false;
      this.input.reset();
      this.audio.mood(true, 0);
      this.screens.pause(this.index);
    } else this.screens.onBack?.();
  }
  private endIntro(): void {
    if (!this.intro) return;
    this.intro = false;
    $('card').className = '';
  }
  private autoPause(): void {
    if (this.mode === 'play') this.escape();
  }

  private resume(): void {
    this.mode = 'play';
    this.screens.close();
    this.input.reset();
    this.input.enabled = true;
  }

  /** Saved at once: the page may close before the ending is over. */
  private saveRun(): void {
    this.saved = true;
    const w = this.world;
    const run = { ticks: w.wonAt, sparks: w.sparks, fireflies: w.fireflies };
    this.foundAll = STAGES.every(
      s =>
        !total(s, 'Firefly') ||
        this.save.stages[s.id]?.fireflies === (1 << total(s, 'Firefly')) - 1
    );
    this.best = record(this.save, STAGES[this.index]!.id, run);
    store(this.save);
  }

  private finish(): void {
    const w = this.world;
    const run = {
      ticks: w.wonAt,
      sparks: w.sparks,
      fireflies: w.fireflies,
      outs: w.outs
    };
    this.mode = 'done';
    this.input.enabled = false;
    $('touch').hidden = true;
    $('hud').hidden = true;
    this.screens.cleared(this.index, run, this.best);
  }

  // --- Loop ----------------------------------------------------------------

  private frame(now: number): void {
    requestAnimationFrame(t => this.frame(t));
    const dt = Math.min(100, now - this.last);
    this.last = now;
    this.menuPad();
    if (this.mode !== 'pause') this.bank += dt;
    // The bank starts half full, so that at 60 Hz small variations in timing
    // never lead to none or two steps in one frame.
    let n = 0;
    while (this.bank >= STEP && n < 5) {
      this.bank -= STEP;
      n++;
      this.tick();
    }
    if (n === 5) this.bank = STEP / 2;
    this.renderer.iris = this.fade ** 2;
    this.renderer.draw(Math.min(1, this.bank / STEP));
  }

  /** One simulation step with everything that belongs to it. */
  tick(keys?: number): void {
    this.clock++;
    const w = this.world;
    if (this.fade > 0 && !(this.mode === 'play' && w.won))
      this.fade = Math.max(0, this.fade - 0.03);
    this.renderer.remember();
    if (this.renderer.takeFreeze()) return;
    if (this.mode === 'title') {
      w.step(this.demo[this.demoAt++] ?? 0);
      if (this.demo.length && this.demoAt > this.demo.length + 30) {
        this.load(0);
        this.demoAt = 0;
        return;
      }
      this.renderer.update(w.events);
      w.events = [];
      return;
    }
    this.input.flameOut = w.flame.state === 'fly' || w.flame.state === 'hover';
    const now = keys ?? this.input.read();
    // The pad's start button has just opened the pause menu.
    if (this.isPaused()) return;
    w.step(now);
    for (const e of w.events) this.audio.react(e);
    this.renderer.update(w.events);
    w.events = [];
    this.audio.steps(
      w.player.grounded && Math.abs(w.player.vx) > 1 && !w.won,
      w.tick
    );
    this.sound();
    if (this.mode === 'play') this.playing();
  }

  private sound(): void {
    const w = this.world;
    const p = w.player;
    const b = w.boss;
    if (w.level.theme === 'lantern')
      this.audio.play(w.won ? 'end' : b?.active ? 'boss' : 'lantern');
    let tense = w.flame.state !== 'held' ? 0.45 : 0;
    for (const e of w.entities)
      if (
        !e.gone &&
        (e.type === 'Snuffler' || e.type === 'Moth' || e.type === 'Shade') &&
        Math.hypot(e.x - p.x, e.y - p.y) < 170
      )
        tense = 1;
    if (w.level.theme === 'storm' || w.level.theme === 'tower')
      tense = Math.max(tense, 0.7);
    this.audio.mood(
      w.outTimer > 0 || (w.flame.state !== 'held' && !w.won && !p.leaping),
      w.won ? 0 : tense
    );
  }

  private playing(): void {
    const w = this.world;
    if (this.clock >= (this.waiting ? CARD_SHORT : CARD)) this.endIntro();
    this.showHud();
    const h = w.entities.find(
      e =>
        e.type === 'Hint' &&
        w.player.cx > e.x - 10 &&
        w.player.cx < e.x + e.w + 10 &&
        w.player.cy > e.y - 24 &&
        w.player.cy < e.y + e.h + 24
    );
    const key = h ? String(h.data!.props['key']) : '';
    if (key && this.intro) this.waiting = key;
    else if (key || (this.waiting && !this.intro)) {
      this.setHint(key || this.waiting);
      this.waiting = '';
      this.hintOff = 100;
    } else if (this.hintOff > 0 && --this.hintOff === 0) this.setHint('');
    if (!w.won) return;
    this.setHint('');
    const since = w.tick - w.wonAt;
    if (!this.saved) this.saveRun();
    $('touch').classList.add('rest');
    if (w.level.theme === 'lantern') {
      const all = this.foundAll;
      if (since === 90) this.card('', tr('end1'));
      if (since === 420) this.card('', tr('end2'));
      if (since === 750 && all) this.card('', tr('endAll'));
      if (since === (all ? 1080 : 760)) {
        $('card').className = '';
        this.finish();
      }
      return;
    }
    if (since > 105) this.fade = Math.min(1, this.fade + 0.025);
    if (since === 160) this.finish();
  }

  private setHint(key: string): void {
    if (key === this.hintKey) return;
    this.hintKey = key;
    const touch = $('game').classList.contains('touch');
    const text =
      (touch && trMaybe(`touch.${key}`)) || (key && trMaybe(`hint.${key}`));
    if (text) $('hint').textContent = text;
    $('hint').classList.toggle('show', !!text);
  }

  private showHud(): void {
    const w = this.world;
    const dpr = Math.min(3, devicePixelRatio || 1);
    const wax = Math.max(0, w.player.wax);
    if (wax !== this.shownWax) {
      this.shownWax = wax;
      $('wax').replaceChildren(
        ...Array.from({ length: w.maxWax }, (_, i) => {
          const c = Renderer.icon('wax', 24, dpr);
          if (i >= wax) c.classList.add('gone');
          return c;
        })
      );
      $('wax').setAttribute('aria-label', `${wax} / ${w.maxWax}`);
    }
    if (w.sparks !== this.shownSparks && total(w.level, 'Spark')) {
      this.shownSparks = w.sparks;
      $('sparks').replaceChildren(
        Renderer.icon('spark', 20, dpr),
        String(w.sparks)
      );
    } else if (!total(w.level, 'Spark')) $('sparks').replaceChildren();
    if (w.fireflies !== this.shownFlies) {
      this.shownFlies = w.fireflies;
      $('flies').replaceChildren(
        ...flies(w.fireflies, total(w.level, 'Firefly'), 22)
      );
    }
  }

  /** Menus with a gamepad: move the focus and press buttons. */
  private menuPad(): void {
    const { screens } = this;
    const acts = [
      () => screens.move(1),
      () => screens.move(-1),
      () => screens.side(1),
      () => screens.side(-1),
      () => screens.press(),
      () => screens.onBack?.()
    ];
    let now = 0;
    for (const p of navigator.getGamepads?.() ?? []) {
      if (!p?.connected) continue;
      const [x = 0, y = 0] = p.axes;
      const on = (i: number): boolean => p.buttons[i]?.pressed ?? false;
      [
        y > 0.5 || on(13),
        y < -0.5 || on(12),
        x > 0.5 || on(15),
        x < -0.5 || on(14),
        on(0),
        on(1) || on(9)
      ].forEach((v, i) => {
        if (v) now |= 1 << i;
      });
    }
    // Buttons held since before the menu opened count as already handled.
    const fresh = now & ~this.padHeld;
    this.padHeld = now;
    if (fresh && screens.open) acts[Math.log2(fresh & -fresh)]!();
  }

  /** For tools and tests in development builds. */
  get debug() {
    return { world: this.world, renderer: this.renderer, mode: this.mode };
  }
}

try {
  const game = new Game();
  if (import.meta.env.DEV) Object.assign(window, { game });
} catch (e) {
  console.error(e);
  const p = document.createElement('p');
  p.textContent = `${tr('failed')} ${e instanceof Error ? e.message : ''}`;
  $('screen').className = 'dim';
  $('screen').replaceChildren(p);
}
