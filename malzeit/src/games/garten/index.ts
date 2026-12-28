import type { App, Game } from '../../core/app.ts';
import type { Song } from '../../core/audio.ts';
import { numpad } from '../../core/numpad.ts';
import { choices, type Task } from '../../core/tasks.ts';
import { el, fit, offer } from '../../core/ui.ts';
import * as draw from './draw.ts';
import * as g from './garden.ts';
import { feast, mole, Weather } from './joy.ts';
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

function mount(root: HTMLElement, app: App): () => void {
  const { audio, store } = app;
  const trainer = app.trainer();
  // Saved at once, so that the orders stay the ones that were shown first.
  let garden = store.update('garten', g.readGarden, x =>
    g.fillOrders(x, Math.random)
  );

  /** Changes the garden as it is stored now, also by another tab. */
  function change<T>(edit: (x: g.Garden) => T): T {
    let out!: T;
    garden = store.update('garten', g.readGarden, x => {
      g.fillOrders(x, Math.random);
      out = edit(x);
    });
    render();
    return out;
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const weather = new Weather();
  const front = el('canvas', { class: 'front', 'aria-hidden': 'true' });
  const back = el('canvas', { 'aria-hidden': 'true' });
  const coins = el('span', { class: 'count coins' });
  const note = el('div', { class: 'note', role: 'status' });
  const orders = el('div', { class: 'orders' });
  const beds = el('div', { class: 'beds' });
  const stock = el('div', { class: 'stock', 'aria-label': 'Vorrat' });
  const panel = el('div', { class: 'panelwrap' });
  const shopButton = el(
    'button',
    { type: 'button', class: 'go small', onclick: () => shop() },
    'Laden'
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
      beds,
      el('div', { class: 'gardenfoot' }, stock, shopButton)
    ),
    front,
    note,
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
  const now = (): number => Date.now();

  function bedLabel(b: g.Bed | null, ripe: boolean): string {
    if (!b) return 'Säen';
    if (ripe) return 'Ernten!';
    return 'Gießen';
  }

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
            ready ? null : el('small', {}, `du hast ${have}`)
          ),
          ready
            ? el(
                'button',
                {
                  type: 'button',
                  class: 'pay',
                  onclick: (e: Event) => {
                    fly(e.currentTarget as HTMLElement, o.pay);
                    const got = change(x => g.deliver(x, i, Math.random));
                    if (got) {
                      audio.fanfare();
                      say(`Danke! ${got} Taler für dich.`);
                    }
                  }
                },
                `+${o.pay} Taler`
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
    const first = garden.harvests === 0 && garden.beds.every(b => !b);
    beds.replaceChildren(
      ...garden.beds.map((b, i) => {
        const c = el('canvas', { 'aria-hidden': 'true' });
        bedViews.push(c);
        const ripe = !!b && b.ripe <= now();
        return el(
          'button',
          {
            type: 'button',
            class: `bed ${b ? (ripe ? 'ripe' : 'grows') : 'empty'} ${first && i === 0 ? 'first' : ''}`,
            onclick: () => tapBed(i)
          },
          c,
          el('span', { class: 'bedlabel' }, bedLabel(b, ripe)),
          b ? el('span', { class: 'bedtask' }, `${b.a} · ${b.b}`) : null
        );
      })
    );
    stock.replaceChildren(
      ...garden.crops.map(id =>
        el(
          'span',
          {
            class: 'have',
            'aria-label': `${garden.stock[id] ?? 0} ${g.cropOf(id).name}`
          },
          fruitIcon(id, 30),
          String(garden.stock[id] ?? 0)
        )
      )
    );
    const cheapest = Math.min(
      g.bedPrice(garden) ?? Infinity,
      ...g.CROPS.filter(c => !garden.crops.includes(c.id)).map(c => c.price),
      ...g.HELPERS.filter(h => !garden.helpers.includes(h.id)).map(h => h.price)
    );
    shopButton.classList.toggle('calls', garden.coins >= cheapest);
    paintBack();
    paintBeds();
  }

  /** Coins fly from where they were earned into the purse. */
  function fly(from: HTMLElement, n: number): void {
    if (calm) return;
    // Coins fly over an open panel, rain falls behind it.
    if (weather.left <= 0) front.style.zIndex = '30';
    const base = root.getBoundingClientRect();
    const a = from.getBoundingClientRect();
    const b = coins.getBoundingClientRect();
    weather.pay(
      a.left + a.width / 2 - base.left,
      a.top + a.height / 2 - base.top,
      b.left + 18 - base.left,
      b.top + b.height / 2 - base.top,
      n
    );
    animate();
  }

  let raf = 0;
  function animate(): void {
    if (raf) return;
    let last = performance.now();
    const frame = (t: number): void => {
      const [w, h, dpr] = size;
      const c = front.getContext('2d')!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      weather.draw(c, w, h, Math.min(0.25, Math.max(0, t - last) / 1000));
      last = t;
      raf = weather.busy ? requestAnimationFrame(frame) : 0;
    };
    raf = requestAnimationFrame(frame);
  }

  const growing = (): boolean => garden.beds.some(b => b && b.ripe > now());
  let stopRain = (): void => {};
  /** Seconds until clouds come by; they count only while something grows. */
  let dry = 25 + Math.random() * 20;
  function shower(): void {
    if (!growing()) return;
    dry = 45 + Math.random() * 45;
    if (!calm) {
      weather.left = 6;
      front.style.zIndex = '';
      animate();
    }
    stopRain = audio.rain(5);
    say('Regen! Alles wächst ein Stück.', 3200);
    wet = window.setTimeout(() => {
      // Drawn anew, the button in focus stays in focus.
      const buttons = (): HTMLElement[] => [
        ...root.querySelectorAll<HTMLElement>('.order button, .bed')
      ];
      const at = buttons().indexOf(document.activeElement as HTMLElement);
      change(x => g.rain(x, now()));
      if (at >= 0) buttons()[at]?.focus({ preventScroll: true });
    }, 1500);
  }
  let wet = 0;

  let size: [number, number, number] = [1, 1, 1];
  function paintBack(): void {
    const [w, h, dpr] = size;
    const c = back.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const top =
      beds.getBoundingClientRect().top - root.getBoundingClientRect().top;
    draw.scenery(c, w, h, Math.max(60, top - 26), garden.helpers);
    // Moritz looks after the garden where there is room beside the beds.
    const room =
      beds.getBoundingClientRect().left - root.getBoundingClientRect().left;
    if (room > 90) {
      c.translate(room / 2, h * 0.8);
      c.scale(110, 110);
      mole(c, 0, false);
    }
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
        now: now(),
        growth: b ? g.growth(b, now()) : 0,
        time: t
      });
    });
  }

  function tapBed(i: number): void {
    const b = garden.beds[i];
    if (b === undefined) return;
    if (!b) sow(i);
    else if (b.ripe <= now()) gather(i, b);
    else watering(i, b);
  }

  // --- Panels -------------------------------------------------------------------

  let onKey: ((e: KeyboardEvent) => boolean) | null = null;
  let closing: (() => void) | null = null;
  let lastFocus = -1;

  /** Keys must not press what lies behind an open panel. */
  function reachable(yes: boolean): void {
    for (const e of root.children)
      if (e !== panel) (e as HTMLElement).inert = !yes;
  }
  function open(...children: (Node | null)[]): HTMLElement {
    closing?.();
    closing = null;
    onKey = null;
    const box = el('section', { class: 'panel', role: 'dialog' }, ...children);
    panel.replaceChildren(box);
    reachable(false);
    return box;
  }
  function close(): void {
    closing?.();
    closing = null;
    onKey = null;
    panel.replaceChildren();
    reachable(true);
    if (lastFocus >= 0)
      (beds.children[lastFocus] as HTMLElement | undefined)?.focus({
        preventScroll: true
      });
    lastFocus = -1;
  }
  const closeButton = (label = 'Zurück'): HTMLButtonElement =>
    el('button', { type: 'button', class: 'quiet', onclick: close }, label);

  function sow(i: number): void {
    lastFocus = i;
    if (garden.crops.length === 0) return;
    const list = garden.crops.map(id => {
      const c = g.cropOf(id);
      const wanted = garden.orders.some(
        o => o.crop === id && (garden.stock[id] ?? 0) < o.n
      );
      return el(
        'button',
        {
          type: 'button',
          class: 'choice',
          onclick: () => {
            const t = trainer.next();
            change(x => g.plant(x, i, id, t, now()));
            // Time to read what was sown.
            dry = Math.max(dry, 6);
            audio.squash();
            close();
            say(`${t.a} Reihen mit je ${t.b} ${c.name}`);
          }
        },
        fruitIcon(id, 54),
        el('b', {}, c.name),
        el('small', {}, wanted ? 'wird bestellt' : `${c.grow} Sekunden`)
      );
    });
    open(
      el('h2', {}, 'Was säst du?'),
      el('div', { class: 'choices seeds' }, ...list),
      closeButton()
    );
    list[0]!.focus({ preventScroll: true });
  }

  let thirsty: Task | null = null;
  /** Beds whose count was wrong and that are not gathered yet. */
  const snails = new Set<string>();

  function watering(i: number, b: g.Bed): void {
    lastFocus = i;
    // Closed without an answer, the same task waits here.
    const t = (thirsty ??= trainer.next());
    const since = performance.now();
    const text = el('div', { class: 'ask' }, `${t.a} · ${t.b}`);
    const info = el(
      'p',
      { class: 'help', role: 'status' },
      'Richtig gerechnet? Dann wächst das Beet ein großes Stück.'
    );
    const options = choices(t, 3).map(v =>
      el(
        'button',
        {
          type: 'button',
          class: 'answer',
          onclick: (e: Event) => {
            thirsty = null;
            const ok = trainer.answer(t, v, { ms: performance.now() - since });
            for (const o of options) {
              o.disabled = true;
              if (o.textContent === String(t.result)) o.classList.add('good');
            }
            text.textContent = `${t.a} · ${t.b} = ${t.result}`;
            onKey = null;
            if (ok) {
              audio.right(trainer.right);
              audio.whoosh();
              info.textContent = 'Platsch!';
              change(x => g.water(x, i, now()));
              timer = window.setTimeout(close, 800);
            } else {
              audio.wrong();
              (e.currentTarget as HTMLElement).classList.add('bad');
              info.textContent =
                'Daneben gegossen. Merk dir das Ergebnis, die Aufgabe kommt wieder.';
              next.textContent = 'Weiter';
              next.focus({ preventScroll: true });
            }
          }
        },
        String(v)
      )
    );
    let timer = 0;
    const next = closeButton();
    open(
      el('h2', {}, 'Gießen'),
      text,
      el('div', { class: 'answers' }, ...options),
      info,
      next
    );
    closing = () => clearTimeout(timer);
    onKey = e => {
      const n = '123'.indexOf(e.key);
      if (n < 0 || !e.key) return false;
      options[n]!.click();
      return true;
    };
    void b;
  }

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
    const bed = `${i} ${b.planted}`;
    let missed = snails.has(bed);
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
          snails.add(bed);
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
        now: now(),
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
      const n = change(x => g.harvest(x, i, now(), all));
      if (all) audio.right(Math.min(7, trainer.right));
      else audio.pop();
      clearInterval(timer);
      timer = 0;
      // Gathered in another tab meanwhile.
      if (n === 0) {
        close();
        return;
      }
      if (all) {
        celebrate(crop, n, g.bonus(b));
        return;
      }
      info.textContent = `${n} geerntet, die anderen haben die Schnecken geholt.`;
      counting = window.setTimeout(close, 2200);
    }
  }

  /** Moritz brings the basket; goes on by itself or with a tap. */
  function celebrate(crop: g.Crop, n: number, extra: number): void {
    const picture = el('canvas', { class: 'feast', 'aria-hidden': 'true' });
    const on = el(
      'button',
      { type: 'button', class: 'go', onclick: () => close() },
      'Weiter'
    );
    open(
      picture,
      el('h2', {}, `${n} ${crop.name}!`),
      el(
        'p',
        { class: 'fieldtext', role: 'status' },
        `Dazu ${extra} Taler fürs Zählen.`
      ),
      on
    ).classList.add('feasts');
    offer(on);
    fly(on, extra);
    const start = performance.now();
    let ticks = 0;
    const paint = (): void => {
      const w = picture.clientWidth;
      const h = picture.clientHeight;
      const dpr = Math.min(2, devicePixelRatio || 1);
      picture.width = Math.round(w * dpr);
      picture.height = Math.round(h * dpr);
      const c = picture.getContext('2d')!;
      c.scale(dpr, dpr);
      const t = calm ? 9 : (performance.now() - start) / 1000;
      feast(c, w, h, crop.id, n, t);
      if (!calm && t < 1.05 && t > 0.15 + ticks * 0.09) {
        ticks++;
        audio.tick();
      }
    };
    paint();
    const drawing = calm ? 0 : window.setInterval(paint, 20);
    const leaving = window.setTimeout(close, 3000);
    closing = () => {
      clearInterval(drawing);
      clearTimeout(leaving);
    };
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
              if (!buy()) return;
              audio.fanfare();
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
            draw.bed(c, 100, 80, null, { now: 0, growth: 0, time: 0 });
          }),
          () => change(g.buyBed)
        )
      );
    for (const c of g.CROPS)
      if (!garden.crops.includes(c.id))
        wares.push(
          item(
            c.name,
            `Bringen mehr Taler, wachsen ${c.grow} Sekunden.`,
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
        : el('p', {}, 'Du hast alles gekauft. Was für ein Garten!'),
      closeButton('In den Garten')
    );
  }

  // --- Running ---------------------------------------------------------------------

  const keys = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      if (panel.childElementCount) close();
      else app.exit();
      return;
    }
    if (onKey?.(e)) return;
    if (!panel.childElementCount && /^[1-6]$/.test(e.key))
      tapBed(Number(e.key) - 1);
  };
  document.addEventListener('keydown', keys);
  const elsewhere = (): void => {
    garden = store.game('garten', g.readGarden);
    g.fillOrders(garden, Math.random);
    render();
  };
  addEventListener('storage', elsewhere);

  let ripe = '';
  const ticking = window.setInterval(() => {
    if (document.hidden) return;
    if (!panel.childElementCount && growing() && (dry -= 0.06) < 0) shower();
    const state = garden.beds.map(b => (b && b.ripe <= now() ? 1 : 0)).join('');
    if (state !== ripe) {
      if (state.includes('1') && ripe) audio.pop();
      ripe = state;
      // Only the words change, so keep the focus where it is.
      garden.beds.forEach((b, i) => {
        const e = beds.children[i]!;
        const r = !!b && b.ripe <= now();
        e.classList.toggle('ripe', r);
        e.classList.toggle('grows', !!b && !r);
        e.querySelector('.bedlabel')!.textContent = bedLabel(b, r);
      });
    }
    paintBeds();
  }, 60);
  const unfit = fit(back, (w, h, d) => {
    size = [w, h, d];
    front.width = back.width;
    front.height = back.height;
    paintBack();
  });
  audio.play(SONG);
  render();
  if (garden.harvests === 0 && garden.beds.every(b => !b))
    say('Tippe auf ein Beet und säe etwas!', 5000);
  if (import.meta.env.DEV)
    Object.assign(window, {
      garten: { garden: () => garden, change, shower }
    });

  return () => {
    closing?.();
    clearInterval(ticking);
    clearTimeout(wet);
    stopRain();
    cancelAnimationFrame(raf);
    clearTimeout(noteTimer);
    unfit();
    audio.play(null);
    document.removeEventListener('keydown', keys);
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
      draw.bed(
        c,
        bw,
        bh,
        { crop, a, b, planted: 0, ripe: 1 },
        { now: 1, growth: 1, time: 0.4 }
      );
      c.restore();
    };
    at(w * 0.05, 'erdbeere', 4, 6);
    at(w * 0.53, 'moehre', 3, 7);
  },
  mount
};
export default garten;
