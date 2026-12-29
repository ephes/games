import type { App, Game } from '../../core/app.ts';
import type { Song } from '../../core/audio.ts';
import { label } from '../../core/paint.ts';
import { numpad } from '../../core/numpad.ts';
import { choices, pool, type Task } from '../../core/tasks.ts';
import { el, fit, loop, moveOf, offer } from '../../core/ui.ts';
import { animal } from './animals.ts';
import * as draw from './draw.ts';
import * as g from './garden.ts';
import { type Area, Front, type Spot, spring } from './joy.ts';
import { Lawn } from './lawn.ts';
import { meadow, PLACES } from './meadow.ts';
import { Pull } from './pull.ts';
import './style.css';

const SONG: Song = {
  bpm: 96,
  chords: [
    [-2, 2, 5],
    [3, 7, 10],
    [0, 3, 7],
    [5, 9, 12],
    [-2, 2, 5],
    [3, 7, 10],
    [5, 9, 12],
    [-2, 2, 5]
  ],
  // prettier-ignore
  tune: [
    10, null, null, 14, 17, null, 14, null,
    15, null, null, 12, 10, null, null, null,
    12, null, null, 15, 19, null, 15, null,
    17, null, null, null, null, null, 14, 15,
    17, null, null, 14, 10, null, 14, null,
    15, null, 17, null, 19, null, null, null,
    21, null, 19, null, 17, null, 15, null,
    14, null, null, null, 10, null, null, null
  ],
  voice: 'sine',
  beat: 'soft'
};

/** A small picture as an element, painted in units of its own size. */
function icon(
  size: number,
  paint: (c: CanvasRenderingContext2D) => void,
  zoom = 0.9
): HTMLCanvasElement {
  const c = el('canvas', {
    width: size * 2,
    height: size * 2,
    style: `width:${size}px;height:${size}px`,
    'aria-hidden': 'true'
  });
  const x = c.getContext('2d')!;
  x.translate(size, size);
  x.scale(size * 2 * zoom, size * 2 * zoom);
  paint(x);
  return c;
}
const fruitIcon = (id: string, size: number): HTMLCanvasElement =>
  icon(size, c => draw.fruit(c, id), 0.86);
const friendIcon = (id: string, size: number): HTMLCanvasElement =>
  icon(size, c => {
    c.translate(0, 0.46);
    animal(c, id, { time: 1 });
  });
/** How much rain a bed had, and how much it still wants. */
const dropRow = (need: number, had: number): HTMLElement =>
  el(
    'span',
    { class: 'drops', role: 'img', 'aria-label': `noch ${need - had} gießen` },
    ...Array.from({ length: need }, (_, i) =>
      el('i', { class: i < had ? 'had' : '' })
    )
  );

/** The task in the middle of a cloud, and which bed waits for it. */
interface Thirst {
  at: number;
  task: Task;
  since: number;
  missed: boolean;
}

function mount(root: HTMLElement, app: App): () => void {
  const { audio, store } = app;
  const trainer = app.trainer();
  // Saved at once, so that the orders stay the ones that were shown first.
  let garden = store.update('garten', g.readGarden, x => {
    g.fillOrders(x, Math.random);
    g.welcome(x, trainer.next());
  });

  /** Tasks that were offered or drawn, but not solved; clouds ask them. */
  const rest: Task[] = [];
  const two = (): [Task, Task] => {
    const pair = g.twoTasks(() => trainer.next(), rest);
    rest.splice(0, rest.length - 6);
    return pair;
  };

  /** The next of them whose table is still chosen. */
  function left(): Task | undefined {
    const keys = pool(store.now);
    let task = rest.shift();
    while (task && !keys.includes(task.key)) task = rest.shift();
    return task;
  }

  /** Changes the garden as it is stored now, also by another tab. */
  function change<T>(edit: (x: g.Garden) => T): T {
    let out!: T;
    // Drawn anew, the button in focus stays in focus.
    const buttons = (): HTMLElement[] => [
      ...root.querySelectorAll<HTMLElement>('.order button, .bed')
    ];
    const at = buttons().indexOf(document.activeElement as HTMLElement);
    garden = store.update('garten', g.readGarden, x => {
      g.fillOrders(x, Math.random);
      out = edit(x);
    });
    render();
    if (at >= 0) buttons()[at]?.focus({ preventScroll: true });
    return out;
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const effects = new Front();
  const grass = new Lawn(calm);
  const front = el('canvas', { class: 'front', 'aria-hidden': 'true' });
  const back = el('canvas', { 'aria-hidden': 'true' });
  const coins = el('span', { class: 'count coins' });
  const note = el('div', { class: 'note', role: 'status' });
  const orders = el('div', { class: 'orders' });
  const beds = el('div', { class: 'beds' });
  const sky = el('div', { class: 'sky' });
  const lawn = el('div', {
    class: 'lawn',
    onclick: (e: MouseEvent) => {
      const base = root.getBoundingClientRect();
      if (grass.tap(e.clientX - base.left, e.clientY - base.top)) audio.jump();
    }
  });
  const meter = el('button', {
    type: 'button',
    class: 'meter',
    onclick: () => {
      const left = g.seedsFor(garden) - garden.seeds;
      say(
        left > 0
          ? `Noch ${left} richtige bis zur Riesensaat!`
          : 'Riesensaat! Säe sie in ein leeres Beet.'
      );
    }
  });
  const panel = el('div', { class: 'panelwrap' });
  const shopButton = el(
    'button',
    { type: 'button', class: 'go small', onclick: () => shop() },
    'Laden'
  );
  const homeButton = el(
    'button',
    { type: 'button', class: 'quiet solid', onclick: () => home() },
    'Wiese'
  );
  root.append(
    back,
    el(
      'div',
      { class: 'gardenview' },
      el(
        'div',
        { class: 'hudrow' },
        el(
          'button',
          { type: 'button', class: 'quiet solid', onclick: () => app.exit() },
          'Zurück'
        ),
        el('h1', {}, 'Naschgarten'),
        coins
      ),
      orders,
      sky,
      beds,
      el(
        'div',
        { class: 'gardenfoot' },
        el('div', { class: 'talk' }, note),
        lawn,
        meter,
        homeButton,
        shopButton
      )
    ),
    front,
    panel
  );

  let noteTimer = 0;
  function say(text: string, ms = 2200): void {
    note.textContent = text;
    note.classList.add('show');
    clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => note.classList.remove('show'), ms);
  }

  // --- The garden -------------------------------------------------------------

  let bedViews: HTMLCanvasElement[] = [];
  /** Seconds this garden has been watched. */
  let time = 0;
  /** Beds that shoot up after rain, by place: what was seen and when. */
  const swell = new Map<number, { from: number; at: number }>();
  function shown(i: number, b: g.Bed): number {
    const s = swell.get(i);
    const real = g.growth(b);
    if (!s) return real;
    const q = (time - s.at) / 0.7;
    if (q >= 1) swell.delete(i);
    return q < 0 ? s.from : s.from + (real - s.from) * spring(q);
  }
  const isRipe = (i: number, b: g.Bed | null): boolean =>
    !!b && g.ripe(b) && !swell.has(i);

  /** Everything about a bed that changes while it grows. */
  function dress(i: number): void {
    const e = beds.children[i]!;
    const b = garden.beds[i] ?? null;
    const ripe = isRipe(i, b);
    const dry = thirst?.at === i && !ripe ? thirst : null;
    e.className = `bed ${b ? (ripe ? 'ripe' : 'grows') : 'empty'}`;
    if (dry) e.classList.add(dry.missed ? 'learns' : 'thirsty');
    if (b?.giant) e.classList.add('giant');
    if (!b && g.giantReady(garden)) e.classList.add('first');
    e.querySelector('.bedlabel')!.replaceChildren(
      !b
        ? 'Säen'
        : ripe
          ? b.giant
            ? 'Ziehen!'
            : 'Ernten!'
          : dry
            ? `${dry.task.a} · ${dry.task.b}${dry.missed ? ` = ${dry.task.result}` : ''}`
            : dropRow(g.needs(b), b.drops)
    );
    (e.querySelector('.bedtask') as HTMLElement).hidden = !ripe || !!b?.giant;
  }

  /** Who lives here and still wishes for something. */
  const wishing = (): g.Animal[] =>
    g.residents(garden).filter(a => !garden.wishes.includes(a.id));

  function render(): void {
    coins.textContent = String(garden.coins);
    coins.setAttribute('aria-label', `${garden.coins} Taler`);
    orders.replaceChildren(
      ...garden.orders.map((o, i) => {
        const have = garden.stock[o.crop] ?? 0;
        const ready = have >= o.n;
        const c = g.cropOf(o.crop);
        return el(
          'div',
          { class: `order ${ready ? 'ready' : ''}` },
          icon(46, x => {
            x.translate(0, -0.08);
            x.scale(0.52, 0.52);
            draw.person(x, o.who);
          }),
          el(
            'div',
            { class: 'ordertext' },
            el('b', {}, g.PEOPLE[o.who]!),
            el(
              'span',
              { class: 'wants', role: 'img', 'aria-label': `${o.n} ${c.name}` },
              String(o.n),
              fruitIcon(o.crop, 28)
            ),
            ready
              ? null
              : el('span', {
                  class: 'got',
                  role: 'img',
                  'aria-label': `du hast ${have}`,
                  style: `--part:${Math.round((have / o.n) * 100)}%`
                })
          ),
          ready
            ? el(
                'button',
                {
                  type: 'button',
                  class: 'pay gets',
                  'aria-label': `Liefern für ${o.pay} Taler`,
                  onclick: (e: Event) => {
                    fly(middle(e.currentTarget as HTMLElement), o.pay);
                    const got = change(x => g.deliver(x, i, Math.random));
                    if (got) {
                      audio.fanfare();
                      grass.cheer(1.2);
                      say(`Danke! ${got} Taler für dich.`);
                    }
                  }
                },
                `+${o.pay}`
              )
            : el(
                'button',
                {
                  type: 'button',
                  class: 'later',
                  'aria-label': `Bestellung von ${g.PEOPLE[o.who]} ablehnen`,
                  onclick: () => change(x => g.decline(x, i, Math.random))
                },
                '×'
              )
        );
      })
    );
    beds.dataset.n = String(garden.beds.length);
    bedViews = [];
    beds.replaceChildren(
      ...garden.beds.map((b, i) => {
        const c = el('canvas', { 'aria-hidden': 'true' });
        bedViews.push(c);
        return el(
          'button',
          { type: 'button', onclick: () => tapBed(i) },
          c,
          el('span', { class: 'bedlabel' }),
          el('span', { class: 'bedtask' }, b ? `${b.a} · ${b.b}` : '')
        );
      })
    );
    garden.beds.forEach((_, i) => dress(i));
    const cheapest = Math.min(
      g.bedPrice(garden) ?? Infinity,
      ...g.CROPS.filter(c => !garden.crops.includes(c.id)).map(c => c.price),
      ...g.HELPERS.filter(h => !garden.helpers.includes(h.id)).map(h => h.price)
    );
    shopButton.classList.toggle('calls', garden.coins >= cheapest);
    homeButton.classList.toggle(
      'calls',
      wishing().some(a => garden.coins >= a.price)
    );
    const need = g.seedsFor(garden);
    meter.classList.toggle('full', garden.seeds >= need);
    meter.style.setProperty('--level', `${(garden.seeds / need) * 100}%`);
    meter.setAttribute('aria-label', `Riesensaat: ${garden.seeds} von ${need}`);
    grass.invite(g.residents(garden).map(a => a.id));
    paintBack();
    paintBeds();
  }
  meter.append(
    icon(40, c => {
      c.rotate(0.5);
      c.fillStyle = '#5d9a34';
      c.beginPath();
      c.ellipse(-0.1, -0.4, 0.07, 0.16, -0.6, 0, 7);
      c.ellipse(0.12, -0.42, 0.07, 0.18, 0.6, 0, 7);
      c.fill();
      c.fillStyle = '#b8752f';
      c.beginPath();
      c.moveTo(0, -0.38);
      c.bezierCurveTo(0.5, 0, 0.36, 0.46, 0, 0.46);
      c.bezierCurveTo(-0.36, 0.46, -0.5, 0, 0, -0.38);
      c.fill();
      c.fillStyle = '#e9b36a';
      c.beginPath();
      c.ellipse(-0.12, 0.12, 0.06, 0.16, 0.25, 0, 7);
      c.fill();
    })
  );

  const area = (e: Element): Area => {
    const base = root.getBoundingClientRect();
    const r = e.getBoundingClientRect();
    return {
      x: r.left - base.left,
      y: r.top - base.top,
      w: r.width,
      h: r.height
    };
  };
  const middle = (e: Element): Spot => {
    const a = area(e);
    return { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  };

  /** Coins fly from where they were earned into the purse. */
  function fly(from: Spot, n: number): void {
    if (calm) return;
    const a = area(coins);
    effects.coins(from, { x: a.x + 18, y: a.y + a.h / 2 }, n);
  }

  // --- Clouds ----------------------------------------------------------------------

  let thirst: Thirst | null = null;
  /** When the next bed gets thirsty. */
  let thirstAt = 0.4;
  let watered = 0;
  let stopRain = (): void => {};
  let wet = 0;

  /** The clouds go to this bed. */
  function ask(at: number): void {
    const old = thirst;
    const task = old?.task ?? left() ?? trainer.next();
    thirst = { at, task, since: performance.now(), missed: !!old?.missed };
    if (old) dress(old.at);
    dress(at);
    if (old) return;
    sky.replaceChildren(
      ...choices(task, 3).map((v, i) =>
        el(
          'button',
          {
            type: 'button',
            class: 'cloud',
            style: `--nr:${i}`,
            onclick: (e: Event) => choose(v, e.currentTarget as HTMLElement)
          },
          el('span', {}, String(v))
        )
      )
    );
  }
  function clearSky(): void {
    sky.replaceChildren();
    if (thirst && beds.children[thirst.at]) {
      const at = thirst.at;
      thirst = null;
      dress(at);
    }
    thirst = null;
  }
  /** Finds the next thirsty bed, or none while everything is ripe or empty. */
  function look(): void {
    if (thirst) {
      const b = garden.beds[thirst.at];
      if (b && !g.ripe(b)) return;
      const next = g.thirstiest(garden);
      if (next >= 0) {
        ask(next);
        return;
      }
      // The bed got its rain in another way; the task is asked again later.
      if (!thirst.missed) rest.unshift(thirst.task);
      clearSky();
    } else if (time > thirstAt && !panel.childElementCount) {
      const next = g.thirstiest(garden);
      if (next >= 0) ask(next);
    }
  }

  function choose(v: number, e: HTMLElement): void {
    if (!thirst) return;
    const { task, at, missed, since } = thirst;
    const bed = garden.beds[at];
    if (!bed) return;
    const ok = missed
      ? v === task.result
      : trainer.answer(task, v, { ms: performance.now() - since });
    const from = middle(e);
    const u = area(e).w / 3.7;
    if (!ok) {
      if (missed) return;
      // It rains on Moritz instead, and the right cloud shows itself.
      thirst.missed = true;
      dress(at);
      audio.wrong();
      e.classList.add('gone');
      for (const c of sky.children)
        if (c.textContent === String(task.result)) c.classList.add('right');
        else (c as HTMLButtonElement).disabled = true;
      if (!calm)
        effects.pour(from, grass.moritz(area(lawn)), u, () => {
          grass.soak();
          audio.rain(1);
        });
      say(`Ups, Moritz ist nass! ${task.a} · ${task.b} = ${task.result}`, 3600);
      return;
    }
    if (missed) audio.pop();
    else audio.right(trainer.right);
    const seen = shown(at, bed);
    const keyboard = sky.contains(document.activeElement);
    clearSky();
    thirstAt = time + (calm ? 0.2 : 1.1);
    const full = change(x => {
      const before = g.giantReady(x);
      g.water(x, at, !missed);
      if (!missed) g.learn(x);
      return !before && g.giantReady(x);
    });
    if (!calm) {
      swell.set(at, { from: seen, at: time + 0.75 });
      dress(at);
      effects.pour(from, area(beds.children[at]!), u, () => audio.rain(1));
    }
    if (keyboard) (beds.children[at] as HTMLElement).focus();
    if (!missed && garden.helpers.includes('bienen')) fly(from, 1);
    if (full) seedReady();
    if (!missed && ++watered % g.SHOWER === 0) shower();
  }

  function seedReady(): void {
    say('Die Riesensaat ist fertig! Säe sie in ein leeres Beet.', 4200);
    audio.fanfare();
    grass.cheer(1.4);
  }

  /** Every fifth cloud brings all the others, and a rainbow after them. */
  function shower(): void {
    if (!calm) effects.left = 3.6;
    stopRain = audio.rain(3);
    wet = window.setTimeout(() => {
      garden.beds.forEach((b, i) => {
        if (b && !g.ripe(b) && !calm)
          swell.set(i, { from: shown(i, b), at: time });
      });
      const gold = change(x => g.rain(x));
      say(
        gold.length > 1
          ? 'Der Regenbogen macht zwei Beete golden!'
          : gold.length
            ? 'Der Regenbogen macht ein Beet golden!'
            : 'Regen für alle Beete!',
        3600
      );
      // Just when the rainbow comes out.
    }, 2400);
  }

  let size: [number, number, number] = [1, 1, 1];
  function paintBack(): void {
    const first = beds.children[0];
    if (!first) return;
    const [w, h, dpr] = size;
    const c = back.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // The clouds hang in the sky, the fence stands behind the beds.
    const top = area(first).y;
    // Where it is narrow the shed would stand behind the clouds.
    const horizon = Math.max(60, top - 34);
    draw.scenery(c, w, h, horizon, garden.helpers, w > 540 || horizon > 240);
    effects.rainbow(c, w, horizon);
  }

  function paintBeds(): void {
    const t = performance.now() / 1000;
    bedViews.forEach((c, i) => {
      const b = garden.beds[i] ?? null;
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      const x = c.getContext('2d')!;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, w, h);
      draw.bed(x, w, h, b, {
        growth: b ? shown(i, b) : 0,
        time: t
      });
    });
  }

  function tapBed(i: number): void {
    const b = garden.beds[i];
    if (b === undefined) return;
    if (!b) sow(i);
    else if (g.ripe(b)) {
      swell.delete(i);
      if (b.giant) pulling(i, b);
      else gather(i, b);
    } else if (thirst?.at !== i) {
      // Its turn now, with the same clouds if there are some.
      ask(i);
      audio.tick();
    }
  }

  // --- Panels -------------------------------------------------------------------

  let onKey: ((e: KeyboardEvent) => boolean) | null = null;
  let closing: (() => void) | null = null;
  let lastFocus = -1;
  /** What the open panel does when another tab has changed the garden. */
  let outdated: (() => void) | null = null;
  /** Its bed is not the one it was opened for any more. */
  function changed(): void {
    close();
    say('In diesem Beet hat sich etwas getan.', 2600);
  }

  /** Keys must not press what lies behind an open panel. */
  function reachable(yes: boolean): void {
    for (const e of root.children)
      if (e !== panel) (e as HTMLElement).inert = !yes;
  }
  function open(...children: (Node | null)[]): HTMLElement {
    closing?.();
    closing = null;
    onKey = null;
    outdated = null;
    const box = el('section', { class: 'panel', role: 'dialog' }, ...children);
    panel.replaceChildren(box);
    reachable(false);
    return box;
  }
  function close(): void {
    closing?.();
    closing = null;
    onKey = null;
    outdated = null;
    panel.replaceChildren();
    reachable(true);
    // Only now the clouds can be answered again.
    if (thirst) thirst.since = performance.now();
    if (lastFocus >= 0)
      (beds.children[lastFocus] as HTMLElement | undefined)?.focus({
        preventScroll: true
      });
    lastFocus = -1;
  }
  const closeButton = (label = 'Zurück'): HTMLButtonElement =>
    el('button', { type: 'button', class: 'quiet', onclick: close }, label);

  /** Offered until one of them is sown; closing does not bring others. */
  let plots: [Task, Task] | null = null;

  function sow(i: number): void {
    lastFocus = i;
    const giant = g.giantReady(garden);
    const check = (): void => {
      if (garden.beds[i] || g.giantReady(garden) !== giant) changed();
    };
    const list = garden.crops.map(id => {
      const c = g.cropOf(id);
      const more = g.missing(garden, id);
      const kilos = garden.giants[id];
      return el(
        'button',
        {
          type: 'button',
          class: 'choice',
          onclick: () => {
            if (!giant) {
              howMany(id);
              return;
            }
            if (sown(id, { a: 1, b: 1 }))
              say(`${c.giant} wächst! Gieß das Beet, bis es wackelt.`, 3200);
          }
        },
        fruitIcon(id, 54),
        el('b', {}, c.name),
        el(
          'small',
          {},
          giant
            ? kilos
              ? `bisher ${kilos} Kilo`
              : 'Wer hilft wohl?'
            : more
              ? `${more} bestellt`
              : `du hast ${garden.stock[id] ?? 0}`
        ),
        dropRow(giant ? 3 : c.drops, 0)
      );
    });
    open(
      el('h2', {}, giant ? 'Riesensaat!' : 'Was säst du?'),
      el('div', { class: 'choices seeds' }, ...list),
      closeButton()
    );
    outdated = check;
    list[0]!.focus({ preventScroll: true });

    function sown(id: string, t: Pick<Task, 'a' | 'b'>): boolean {
      elsewhere();
      if (!panel.childElementCount) return false;
      change(x => g.plant(x, i, id, t));
      swell.delete(i);
      thirstAt = Math.max(thirstAt, time + 0.6);
      audio.squash();
      close();
      return true;
    }

    /** A small bed or a big one: the harder task gives more. */
    function howMany(id: string): void {
      const c = g.cropOf(id);
      const pair = (plots ??= two());
      const more = g.missing(garden, id);
      const beds = pair.map((t, k) =>
        el(
          'button',
          {
            type: 'button',
            class: 'choice plot',
            onclick: () => {
              plots = null;
              rest.push(pair[1 - k]!);
              if (sown(id, t))
                say(
                  `${t.a} ${t.a === 1 ? 'Reihe' : 'Reihen'} mit je ${t.b} ${c.name}`
                );
            }
          },
          icon(
            118,
            x => {
              x.translate(-0.5, -0.4);
              x.scale(0.01, 0.01);
              draw.bed(
                x,
                100,
                80,
                { crop: id, a: t.a, b: t.b },
                { growth: 1, time: 0 }
              );
            },
            0.96
          ),
          el('b', {}, `${t.a} · ${t.b}`),
          el('small', {}, k ? 'großes Beet' : 'kleines Beet')
        )
      );
      open(
        el('h2', {}, `Wie viele ${c.name}?`),
        el(
          'p',
          { class: 'help' },
          more
            ? `${more} sind noch bestellt.`
            : 'Ein großes Beet bringt mehr ein.'
        ),
        el('div', { class: 'choices two' }, ...beds),
        closeButton()
      );
      outdated = check;
      beds[0]!.focus({ preventScroll: true });
    }
  }

  /**
   * The last digit closes the panel as soon as it is touched. The click that
   * belongs to this touch would then hit what lies behind.
   */
  let shut = false;
  const touched = (): void => void (shut = false);
  const ghost = (e: MouseEvent): void => {
    // Clicks from the keyboard have no detail and are always meant.
    if (e.detail && shut) e.stopPropagation();
  };
  root.addEventListener('pointerdown', touched, true);
  root.addEventListener('click', ghost, true);

  function gather(i: number, b: g.Bed): void {
    lastFocus = i;
    const crop = g.cropOf(b.crop);
    const task: Task = {
      a: b.a,
      b: b.b,
      result: b.a * b.b,
      key: `${Math.min(b.a, b.b)}x${Math.max(b.a, b.b)}`
    };
    const since = performance.now();
    let missed = !!b.missed;
    let counted: number | undefined = missed ? b.a : undefined;
    const field = el('canvas', { class: 'field', 'aria-hidden': 'true' });
    const info = el(
      'p',
      { class: 'fieldtext', role: 'status' },
      missed
        ? `Zusammen ${task.result}. Tippe es ein!`
        : `${b.a} ${b.a === 1 ? 'Reihe' : 'Reihen'} mit je ${b.b} ${crop.name}`
    );
    const pad = numpad(
      () => task.result,
      v => {
        elsewhere();
        if (!box.isConnected) {
          shut = true;
          return;
        }
        if (missed) {
          if (v !== task.result) {
            audio.wrong();
            info.textContent = `Tippe ${task.result}.`;
            pad.clear();
            return;
          }
          finish(false);
          return;
        }
        const ok = trainer.answer(task, v, {
          ms: performance.now() - since,
          typed: true
        });
        if (ok) finish(true);
        else {
          missed = true;
          // Kept with the bed, so that leaving does not make it a new task.
          change(x => void (x.beds[i]!.missed = true));
          audio.wrong();
          explain();
        }
      },
      () => audio.tick()
    );
    const ask = el('div', { class: 'ask' }, `${b.a} · ${b.b} = `, pad.display);
    const box = open(
      el('div', { class: 'fieldside' }, field, info),
      el('div', { class: 'padside' }, ask, pad.root, closeButton())
    );
    box.classList.add('gather');
    outdated = () => {
      const now = garden.beds[i];
      if (
        !now ||
        now.giant ||
        !g.ripe(now) ||
        now.crop !== b.crop ||
        now.a !== b.a ||
        now.b !== b.b
      )
        changed();
      // Counted wrong over there: here it must not count again.
      else if (now.missed && !missed) gather(i, now);
    };
    onKey = e => pad.key(e);

    const paint = (): void => {
      const w = field.clientWidth;
      const h = field.clientHeight;
      const dpr = Math.min(2, devicePixelRatio || 1);
      field.width = Math.round(w * dpr);
      field.height = Math.round(h * dpr);
      const x = field.getContext('2d')!;
      x.scale(dpr, dpr);
      draw.bed(x, w, h, b, {
        growth: 1,
        time: performance.now() / 1000,
        counted
      });
    };
    let timer = window.setInterval(paint, 50);
    paint();
    let counting = 0;
    closing = () => {
      clearInterval(timer);
      clearTimeout(counting);
    };

    /** Counts row by row, so that the result can be seen growing. */
    function explain(): void {
      pad.root.classList.add('off');
      onKey = null;
      let row = 0;
      const pace = Math.min(700, 4200 / b.a);
      const count = (): void => {
        row++;
        counted = row;
        info.textContent = `${row} · ${b.b} = ${row * b.b}`;
        audio.coin(row);
        if (row < b.a) counting = window.setTimeout(count, pace);
        else
          counting = window.setTimeout(() => {
            info.textContent = `Zusammen ${task.result}. Tippe es ein!`;
            pad.root.classList.remove('off');
            pad.clear();
            onKey = e => pad.key(e);
          }, 500);
      };
      pad.clear();
      counting = window.setTimeout(count, 400);
    }

    function finish(all: boolean): void {
      onKey = null;
      pad.root.classList.add('off');
      pad.display.textContent = String(task.result);
      pad.display.classList.remove('empty');
      const full = g.giantReady(garden);
      const got = change(x => {
        const got = g.harvest(x, i, all);
        if (got && all) g.learn(x);
        return got;
      });
      shut = true;
      if (all) audio.right(Math.min(7, trainer.right));
      else audio.pop();
      close();
      // Gathered in another tab meanwhile.
      if (!got) return;
      pick(i, b, got, all);
      if (!full && g.giantReady(garden)) seedReady();
      else if (!all)
        say(`${got.n} geerntet, die anderen haben die Schnecken geholt.`, 3200);
      else if (b.gold) say(`Goldenes Beet! ${got.coins} Taler dafür.`, 3200);
      else if (got.friend)
        say(`${got.friend.name} hilft: ${got.coins} Taler dafür.`, 2600);
    }
  }

  /** Row by row the plants jump into the basket, counted aloud. */
  function pick(i: number, b: g.Bed, got: g.Harvest, all: boolean): void {
    const { n, friend } = got;
    const bed = area(beds.children[i]!);
    const at = { x: bed.x + bed.w / 2, y: bed.y + bed.h * 0.24 };
    if (got.coins) fly(at, got.coins);
    grass.fill(b.crop, 0);
    if (calm) {
      grass.fill(b.crop, 1);
      return;
    }
    const p = draw.places(bed.w, bed.h, b.a, b.b);
    const pace = Math.min(0.28, 1.5 / b.a);
    const rows = Math.ceil(n / b.b);
    if (friend)
      // Hops along the rows and helps to gather.
      effects.add(0, rows * pace + 0.9, (c, t, q) => {
        const s = Math.min(bed.h * 0.7, 74);
        c.save();
        c.translate(
          bed.x + bed.w * (0.12 + 0.76 * q),
          bed.y + bed.h * 0.86 - s * 0.1
        );
        c.scale(s, s);
        c.globalAlpha = Math.min(1, t * 6, (1 - q) * 6);
        animal(c, friend.id, {
          time: t,
          hop: Math.abs(Math.sin(t * 8)) * 0.6,
          face: 'jubelt'
        });
        c.restore();
      });
    for (let k = 0; k < n; k++) {
      const row = Math.floor(k / b.b);
      const to = grass.basket;
      effects.toss(
        {
          x: bed.x + p.x(k % b.b),
          y: bed.y + p.y(row) - p.size * 0.4
        },
        { x: to.x, y: to.y },
        {
          wait: row * pace + (k % b.b) * 0.018,
          secs: 0.62,
          high: 56,
          size: Math.max(24, p.size * 0.8)
        },
        c => draw.fruit(c, b.crop),
        () => grass.fill(b.crop, (k + 1) / n)
      );
    }
    for (let row = 0; row < rows; row++) {
      const last = row === rows - 1;
      const sum = Math.min(n, (row + 1) * b.b);
      const text = last && all ? `${b.a} · ${b.b} = ${sum}` : String(sum);
      let heard = false;
      effects.add(row * pace, last ? 1.5 : pace, (c, t, q) => {
        if (!heard) {
          heard = true;
          audio.coin(row);
        }
        const s = spring(t / 0.2);
        c.save();
        c.globalAlpha = last ? Math.min(1, (1 - q) * 5) : 1;
        c.translate(at.x, at.y);
        c.scale(s, s);
        const px = Math.min(44, (bed.w * 1.7) / text.length);
        c.lineJoin = 'round';
        c.fillStyle = '#fffaf0';
        c.beginPath();
        c.roundRect(
          -text.length * px * 0.29 - 12,
          -px * 0.68,
          text.length * px * 0.58 + 24,
          px * 1.36,
          px * 0.5
        );
        c.fill();
        label(c, text, 0, 0, px, last ? '#d8402f' : '#3a1f3d');
        c.restore();
      });
    }
    window.setTimeout(() => grass.cheer(1.3), rows * pace * 1000 + 400);
  }

  /** Offered until one of them is solved. */
  let ropes: [Task, Task] | null = null;

  /** The giant: each right answer brings a friend who pulls too. */
  function pulling(i: number, b: g.Bed): void {
    lastFocus = i;
    const crop = g.cropOf(b.crop);
    const crew = g.team(garden, b.crop);
    const scene = new Pull(
      b.crop,
      crew.map(a => a.id),
      b.pulls?.length ?? 0,
      s => {
        if (s === 'tug') audio.squash();
        else if (s === 'pop') {
          audio.jump();
          audio.whoosh();
        } else if (s === 'fall') audio.bump();
        else {
          audio.bump();
          audio.fanfare();
        }
      }
    );
    const field = el('canvas', { class: 'field', 'aria-hidden': 'true' });
    const info = el(
      'p',
      { class: 'fieldtext', role: 'status' },
      scene.joined
        ? `Weiter geht es: schon ${g.kilosOf(b)} Kilo!`
        : 'Moritz schafft es nicht allein. Wähl eine Aufgabe, dann kommt Hilfe!'
    );
    const sum = el('span', {});
    let task: Task | null = null;
    let since = 0;
    let missed = false;
    let got: g.Haul | null = null;
    const pad = numpad(
      () => task?.result ?? -1,
      v => {
        elsewhere();
        if (!box.isConnected) {
          shut = true;
          return;
        }
        if (!task) return;
        if (missed) {
          if (v !== task.result) {
            audio.wrong();
            info.textContent = `Tippe ${task.result}.`;
            pad.clear();
            return;
          }
        } else if (
          !trainer.answer(task, v, {
            ms: performance.now() - since,
            typed: true
          })
        ) {
          missed = true;
          scene.miss();
          audio.wrong();
          info.textContent = `Plumps! ${task.a} · ${task.b} = ${task.result}. Tippe es ein!`;
          pad.clear();
          return;
        }
        helped(task);
      },
      () => audio.tick()
    );
    const offers = el('div', { class: 'ropes' });
    const work = el(
      'div',
      { class: 'work' },
      el('div', { class: 'ask' }, sum, pad.display),
      pad.root
    );
    const side = el(
      'div',
      { class: 'padside' },
      el('div', { class: 'swap' }, work, offers),
      closeButton()
    );
    const box = open(el('div', { class: 'fieldside' }, field, info), side);
    box.classList.add('gather', 'pulls');
    outdated = () => {
      // Out of the ground: only the result is left to show.
      if (scene.joined >= g.PULLS) return;
      const now = garden.beds[i];
      if (
        !now?.giant ||
        now.crop !== b.crop ||
        (now.pulls?.length ?? 0) !== scene.joined
      )
        changed();
    };

    /** A light task or a heavy one: the giant weighs what they come to. */
    function choosing(): void {
      const pair = (ropes ??= two());
      const buttons = pair.map((t, k) =>
        el(
          'button',
          {
            type: 'button',
            class: 'choice rope',
            onclick: () => {
              rest.push(pair[1 - k]!);
              ropes = null;
              start(t);
            }
          },
          el('b', {}, `${t.a} · ${t.b}`),
          el('small', {}, k ? 'schwer' : 'leicht')
        )
      );
      offers.replaceChildren(
        ...buttons,
        el(
          'p',
          { class: 'help' },
          'Je größer das Ergebnis, desto schwerer der Riese.'
        )
      );
      work.classList.add('off');
      offers.hidden = false;
      buttons[0]!.focus({ preventScroll: true });
      onKey = e => {
        const k = { left: 0, right: 1, up: -1, down: -1 }[moveOf(e) ?? 'up'];
        const b = buttons[/^[12]$/.test(e.key) ? Number(e.key) - 1 : k];
        if (!b) return false;
        b.click();
        e.preventDefault();
        return true;
      };
    }
    function start(t: Task): void {
      task = t;
      since = performance.now();
      audio.tick();
      sum.textContent = `${t.a} · ${t.b} = `;
      pad.clear();
      offers.hidden = true;
      work.classList.remove('off');
      pad.root.classList.remove('off');
      onKey = e => pad.key(e);
    }
    choosing();

    function helped(done: Task): void {
      if (!missed) audio.right(scene.joined * 2);
      const friend = crew[scene.joined]!;
      // Kept at once, also if the child leaves now.
      const all = [...(garden.beds[i]?.pulls ?? []), done.result];
      got = change(x => g.pull(x, i, done.result));
      scene.join();
      if (calm) scene.skip();
      pad.display.textContent = String(done.result);
      pad.display.classList.remove('empty');
      pad.root.classList.add('off');
      onKey = null;
      task = null;
      info.textContent = `${friend.name} zieht mit: ${all.join(' + ')}${
        all.length > 1 ? ` = ${all.reduce((x, y) => x + y, 0)}` : ''
      } Kilo!`;
      missed = false;
      if (scene.joined < g.PULLS) return;
      side.remove();
      box.classList.add('won');
    }

    let ended = false;
    let dt = 0;
    const stop = loop(
      () => void (dt += 1 / 60),
      () => {
        const w = field.clientWidth;
        const h = field.clientHeight;
        if (!w || !h) return;
        const dpr = Math.min(2, devicePixelRatio || 1);
        if (field.width !== Math.round(w * dpr))
          field.width = Math.round(w * dpr);
        if (field.height !== Math.round(h * dpr))
          field.height = Math.round(h * dpr);
        const c = field.getContext('2d')!;
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        scene.draw(c, w, h, dt);
        dt = 0;
        if (scene.joined < g.PULLS) {
          if (!onKey && !scene.busy) choosing();
        } else if (scene.landed && !ended) {
          ended = true;
          result();
        }
      }
    );
    closing = stop;

    function result(): void {
      // Pulled out in another tab meanwhile.
      if (!got) {
        close();
        return;
      }
      const { kilos, pay, friend, record } = got;
      grass.fill(b.crop, 1);
      grass.cheer(4);
      const on = el(
        'button',
        {
          type: 'button',
          class: 'go',
          onclick: () => {
            close();
            fly(middle(beds.children[i]!), pay);
          }
        },
        'In den Garten'
      );
      info.replaceWith(
        el('h2', {}, `${crop.giant}!`),
        el(
          'p',
          { class: 'fieldtext', role: 'status' },
          el('b', {}, `${kilos} Kilo schwer`),
          record ? ', dein Rekord!' : '!',
          ` Dafür gibt es ${pay} Taler.`
        ),
        ...(friend
          ? [
              el(
                'p',
                { class: 'movesin' },
                friendIcon(friend.id, 54),
                `${friend.name} zieht ein und erntet mit dir ${crop.name}!`
              )
            ]
          : [])
      );
      box.append(on);
      offer(on);
    }
  }

  /** Where the friends live, what they wish for and who is still to come. */
  function home(): void {
    const rich = wishing().filter(a => garden.coins >= a.price);
    const first = rich[0] ?? wishing()[0] ?? g.residents(garden)[0];
    let chosen: string = first?.id ?? 'maus';
    let since = -9;
    let t = 0;
    const field = el('canvas', { 'aria-hidden': 'true' });
    const card = el('div', { class: 'wishcard', role: 'status' });
    const head = el('h2', {});
    const show = (): void => {
      const a = g.ANIMALS.find(x => x.id === chosen)!;
      const crop = g.cropOf(a.crop);
      const kilos = garden.giants[a.crop];
      const happy = garden.wishes.includes(a.id);
      head.textContent = g.feast(garden) ? 'Gartenfest!' : 'Tierwiese';
      card.replaceChildren(
        fruitIcon(a.crop, 48),
        el(
          'p',
          {},
          el('b', {}, kilos ? a.name : 'Wer wohnt hier wohl?'),
          el(
            'span',
            {},
            !kilos
              ? `Das zeigt sich beim Ziehen: ${crop.giant}.`
              : happy
                ? `Erntet mit dir ${crop.name}. Rekord: ${kilos} Kilo.`
                : `Erntet mit dir ${crop.name}. Wünscht sich ${a.wish}.`
          )
        ),
        ...(kilos && !happy
          ? [
              el(
                'button',
                {
                  type: 'button',
                  class: 'pay gets',
                  'aria-label': `Schenken für ${a.price} Taler`,
                  disabled: garden.coins < a.price,
                  onclick: () => {
                    if (change(x => g.grant(x, a.id))) {
                      audio.fanfare();
                      since = t;
                    }
                    show();
                  }
                },
                String(a.price)
              )
            ]
          : [])
      );
    };
    const places = PLACES.map(id =>
      el('button', {
        type: 'button',
        'aria-label':
          g.residents(garden).find(a => a.id === id)?.name ?? 'noch unbekannt',
        onclick: () => {
          chosen = id;
          since = t;
          audio.jump();
          show();
        }
      })
    );
    show();
    const box = open(
      head,
      el('div', { class: 'meadow' }, field, ...places),
      card,
      closeButton('In den Garten')
    );
    box.classList.add('home');
    outdated = show;
    closing = loop(
      () => void (t += 1 / 60),
      () => {
        const w = field.clientWidth;
        const h = field.clientHeight;
        if (!w || !h) return;
        const dpr = Math.min(2, devicePixelRatio || 1);
        if (field.width !== Math.round(w * dpr))
          field.width = Math.round(w * dpr);
        if (field.height !== Math.round(h * dpr))
          field.height = Math.round(h * dpr);
        const c = field.getContext('2d')!;
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.clearRect(0, 0, w, h);
        meadow(c, w, h, calm ? 0 : t, {
          home: g.residents(garden).map(a => a.id),
          happy: garden.wishes,
          chosen,
          since: calm ? -9 : since
        });
      }
    );
  }

  function shop(): void {
    const item = (
      name: string,
      text: string,
      price: number,
      picture: HTMLElement,
      buy: () => boolean
    ): HTMLElement =>
      el(
        'div',
        { class: 'ware' },
        picture,
        el('div', {}, el('b', {}, name), el('span', {}, text)),
        el(
          'button',
          {
            type: 'button',
            class: 'pay',
            disabled: garden.coins < price,
            onclick: () => {
              // Otherwise another tab was faster: show what there is now.
              if (buy()) audio.fanfare();
              shop();
            }
          },
          `${price} Taler`
        )
      );
    const wares: HTMLElement[] = [];
    const price = g.bedPrice(garden);
    if (price !== undefined)
      wares.push(
        item(
          'Neues Beet',
          'Mehr Platz zum Säen.',
          price,
          icon(48, c => {
            c.translate(-0.5, -0.4);
            c.scale(0.01, 0.01);
            draw.bed(c, 100, 80, null, { growth: 0, time: 0 });
          }),
          () => change(x => g.bedPrice(x) === price && g.buyBed(x))
        )
      );
    for (const c of g.CROPS)
      if (!garden.crops.includes(c.id))
        wares.push(
          item(
            c.name,
            'Mehr Regen, mehr Taler.',
            c.price,
            fruitIcon(c.id, 48),
            () => change(x => g.buyCrop(x, c.id))
          )
        );
    for (const h of g.HELPERS)
      if (!garden.helpers.includes(h.id))
        wares.push(
          item(
            h.name,
            h.text,
            h.price,
            icon(48, c => {
              // The scenery knows how the helpers look.
              c.scale(0.02, 0.02);
              c.beginPath();
              c.rect(-25, -25, 50, 50);
              c.clip();
              const at = { bienen: 0.4, regentonne: 0.55, igel: 0.7 }[h.id];
              c.translate(-300 * at, -108);
              draw.scenery(c, 300, 200, 96, [h.id]);
            }),
            () => change(x => g.buyHelper(x, h.id, Math.random))
          )
        );
    open(
      el('h2', {}, 'Laden'),
      el(
        'p',
        { class: 'purse' },
        'Du hast ',
        el('span', { class: 'count coins' }, String(garden.coins))
      ),
      wares.length
        ? el('div', { class: 'wares' }, ...wares)
        : el(
            'p',
            {},
            wishing().length
              ? 'Du hast alles gekauft. Aber auf der Wiese hat noch jemand einen Wunsch!'
              : 'Du hast alles gekauft. Was für ein Garten!'
          ),
      closeButton('In den Garten')
    );
    outdated = shop;
  }

  // --- Running ---------------------------------------------------------------------

  const keys = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      if (panel.childElementCount) close();
      else app.exit();
      return;
    }
    if (onKey?.(e)) return;
    if (panel.childElementCount) return;
    if (/^[1-6]$/.test(e.key)) tapBed(Number(e.key) - 1);
    const m = moveOf(e);
    if (!m || m === 'down' || e.code === 'Space' || e.repeat) return;
    const cloud = sky.children[{ left: 0, up: 1, right: 2 }[m]];
    if (cloud) {
      e.preventDefault();
      (cloud as HTMLElement).click();
    }
  };
  document.addEventListener('keydown', keys);
  /** Takes over what another tab has saved. */
  function elsewhere(): void {
    store.reload();
    garden = store.game('garten', g.readGarden);
    g.fillOrders(garden, Math.random);
    // The tables may have been changed as well.
    const keys = pool(store.now);
    const fits = (t: Task): boolean => keys.includes(t.key);
    if (!plots?.every(fits)) plots = null;
    if (!ropes?.every(fits)) ropes = null;
    render();
    outdated?.();
  }
  addEventListener('storage', elsewhere);

  let ripe = '';
  let drawn = 0;
  let arched = false;
  let painted = 0;
  const stop = loop(
    () => void (time += 1 / 60),
    () => {
      look();
      const state = garden.beds.map((b, i) => (isRipe(i, b) ? 1 : 0)).join('');
      if (state !== ripe) {
        if (state.includes('1') && ripe) audio.pop();
        ripe = state;
        garden.beds.forEach((_, i) => dress(i));
      }
      // Plants sway slowly, only those shooting up need every picture.
      if (swell.size || time - painted > 0.05) {
        painted = time;
        paintBeds();
      }
      if (effects.colourful || arched) {
        arched = effects.colourful;
        paintBack();
      }
      const dt = time - drawn;
      drawn = time;
      const [w, h, dpr] = size;
      const c = front.getContext('2d')!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      grass.draw(c, area(lawn), dt);
      effects.draw(c, w, h, dt);
    }
  );
  const unfit = fit(back, (w, h, d) => {
    size = [w, h, d];
    front.width = back.width;
    front.height = back.height;
    paintBack();
  });
  audio.play(SONG);
  render();
  if (garden.harvests === 0) say('Durst! Welche Wolke passt?', 6000);
  if (import.meta.env.DEV)
    Object.assign(window, {
      garten: {
        garden: () => garden,
        change,
        shower,
        thirst: () => thirst
      }
    });

  return () => {
    closing?.();
    stop();
    clearTimeout(wet);
    stopRain();
    clearTimeout(noteTimer);
    unfit();
    audio.play(null);
    document.removeEventListener('keydown', keys);
    root.removeEventListener('pointerdown', touched, true);
    root.removeEventListener('click', ghost, true);
    removeEventListener('storage', elsewhere);
  };
}

const garten: Game = {
  id: 'garten',
  order: 20,
  title: 'Naschgarten',
  about:
    'Säe Beete, gieße sie und ernte. Wie viele es sind, sagt dir das Einmaleins.',
  cover(c, w, h) {
    draw.scenery(c, w, h, h * 0.36, ['bienen', 'igel']);
    const bw = w * 0.42;
    const bh = h * 0.46;
    const at = (x: number, crop: string, a: number, b: number): void => {
      c.save();
      c.translate(x, h * 0.47);
      draw.bed(c, bw, bh, { crop, a, b }, { growth: 1, time: 0.4 });
      c.restore();
    };
    at(w * 0.05, 'erdbeere', 4, 6);
    at(w * 0.53, 'moehre', 3, 7);
  },
  mount
};
export default garten;
