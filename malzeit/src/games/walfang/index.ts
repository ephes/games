import type { App, Game } from '../../core/app.ts';
import type { Song } from '../../core/audio.ts';
import { missedList } from '../../core/parts.ts';
import type { Trainer } from '../../core/tasks.ts';
import { away, el, fit, loop, moveOf } from '../../core/ui.ts';
import {
  buy,
  buyLevel,
  buyShip,
  coinsOf,
  EXTRAS,
  Fleet,
  fleetOf,
  GUST,
  type Item,
  levelPrice,
  LEVELS,
  MOBY_COINS,
  NEEDED,
  payOf,
  perMinute,
  readProgress,
  ready,
  roomOf,
  scaleOf,
  seaOf,
  seaOfLevel,
  SEAS,
  sell,
  SHIP_PRICE,
  SHIPS,
  stagePrice,
  STAGES,
  stow,
  travel,
  TRIP,
  upgrade,
  Voyage,
  type Ware,
  wareCost
} from './sim.ts';
import { View } from './view.ts';
import './style.css';

const SONG: Song = {
  bpm: 116,
  chords: [
    [0, 3, 7],
    [0, 3, 7],
    [-2, 2, 5],
    [0, 3, 7],
    [3, 7, 10],
    [-2, 2, 5],
    [0, 3, 7],
    [-5, -1, 2]
  ],
  // prettier-ignore
  tune: [
    12, null, 12, 14, 15, null, 12, null,
    19, null, 15, null, 12, null, null, null,
    10, null, 10, 12, 14, null, 10, null,
    12, null, 15, 14, 12, null, null, null,
    15, null, 15, 17, 19, null, 22, null,
    17, null, 14, null, 10, null, null, null,
    12, null, 15, null, 19, 17, 15, 14,
    11, null, 14, null, 7, null, null, null
  ],
  voice: 'triangle',
  beat: 'bounce'
};

function mount(root: HTMLElement, app: App): () => void {
  const { audio, store } = app;
  const id = 'walfang';
  let progress = store.game(id, readProgress);
  const save = (edit: (p: typeof progress) => void): void => {
    progress = store.update(id, readProgress, edit);
    view.own = progress.own;
    view.barrels = progress.barrels;
    view.pod = Math.min(5, progress.at + 1);
  };
  const trips = progress.fleets.map(ships => new Fleet(ships.length));

  const view = new View();
  view.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = matchMedia('(pointer: coarse)').matches;
  let trainer: Trainer = app.trainer();
  let voyage = new Voyage(trainer, () => progress);
  let state: 'title' | 'play' | 'pause' = 'title';

  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const question = el('div', { class: 'question', role: 'status' });
  const note = el('div', { class: 'note', role: 'status' });
  const coins = el('span', { class: 'count coins' });
  const oil = el('span', { class: 'count oil' });
  const gain = el('span', { class: 'gain', 'aria-hidden': 'true' });
  const tabs = el('div', { class: 'upto tabs', role: 'group' });
  let tab: 'gear' | 'fleet' | 'level' = 'gear';
  const shop = el('div', { class: 'shelf' });
  const act = el('button', { class: 'go act', type: 'button', onclick: doIt });
  const home = el(
    'button',
    {
      class: 'quiet harbour',
      type: 'button',
      onclick: () => {
        voyage.goHome();
        audio.whoosh();
      }
    },
    'Zum Hafen'
  );
  const hud = el(
    'div',
    { class: 'hud', hidden: true },
    el(
      'div',
      { class: 'hudrow' },
      el('div', { class: 'purse' }, coins, oil, gain),
      el(
        'button',
        {
          class: 'round',
          type: 'button',
          'aria-label': 'Pause',
          onclick: () => pause()
        },
        el('i', { class: 'pauseicon' })
      )
    ),
    question,
    note,
    el('div', { class: 'deck' }, tabs, shop, act, home)
  );
  const panel = el('div', { class: 'panelwrap' });
  root.append(canvas, hud, panel);

  let timer = 0;
  function say(text: string, ms = 2600): void {
    note.textContent = text;
    note.classList.add('show');
    clearTimeout(timer);
    timer = window.setTimeout(() => note.classList.remove('show'), ms);
  }
  function ask(text: string, look = ''): void {
    question.textContent = text;
    question.className = `question ${text ? 'show' : ''} ${look}`;
  }

  // --- Pier ------------------------------------------------------------------------

  function wares(): void {
    const open = ready(progress);
    const at = shop.scrollLeft;
    const list = open ? EXTRAS : NEEDED;
    const card = (w: Ware): HTMLElement => {
      const has = progress.own.includes(w.id);
      return el(
        'button',
        {
          type: 'button',
          class: `goods ${has ? 'has' : ''}`,
          'data-ware': w.id,
          'data-price': has ? null : wareCost(progress, w),
          onclick: () => purchase(w)
        },
        el('b', {}, w.name),
        el('small', {}, w.about),
        el(
          'span',
          { class: has ? '' : 'cost' },
          has ? 'Gekauft' : coinsOf(wareCost(progress, w))
        )
      );
    };
    shop.replaceChildren(
      ...(open && tab === 'fleet'
        ? harbour()
        : open && tab === 'level'
          ? levels()
          : list.map(card))
    );
    shop.classList.toggle('many', open);
    shop.scrollLeft = at;
    tabs.replaceChildren(
      ...(
        [
          ['gear', 'Ausrüstung'],
          ['fleet', 'Flotte'],
          ['level', `Level ${progress.at + 1}`]
        ] as const
      ).map(([id, name]) =>
        el(
          'button',
          {
            type: 'button',
            'data-tab': id,
            'aria-pressed': String(tab === id),
            onclick: () => {
              tab = id;
              shop.scrollLeft = 0;
              audio.pop();
              wares();
              tabs
                .querySelector<HTMLElement>(`[data-tab=${id}]`)
                ?.focus({ preventScroll: true });
              if (id === 'fleet')
                say(
                  fleetOf(progress).length
                    ? `Du verdienst ${coinsOf(perMinute(progress))} Münzen pro Minute.`
                    : 'Kauf Schiffe, die von allein Geld verdienen!',
                  4000
                );
            }
          },
          name,
          id === 'fleet' && perMinute(progress)
            ? el(
                'span',
                { class: 'rate' },
                `: ${coinsOf(perMinute(progress))}/Min.`
              )
            : null
        )
      )
    );
    afford();
  }
  /** Coins also come in while the shop is open. */
  function afford(): void {
    for (const b of shop.querySelectorAll<HTMLButtonElement>('.goods'))
      b.disabled = !b.dataset.price || progress.coins < Number(b.dataset.price);
  }
  /** A card with a price that does something and says so. */
  function offerOf(
    id: string,
    look: string,
    name: string,
    lines: string[],
    price: number | null,
    pay: (p: typeof progress) => boolean,
    thanks: string,
    tag = price === null ? 'Fertig!' : coinsOf(price)
  ): HTMLElement {
    return el(
      'button',
      {
        type: 'button',
        class: `goods ${look}`,
        'data-ware': id,
        'data-price': price,
        onclick: () => {
          const { at } = progress;
          let done = false;
          save(p => (done = pay(p)));
          if (done) {
            audio.coin(3);
            audio.clink();
            say(thanks, 3500);
            if (progress.at !== at) arrive();
          }
          wares();
          show();
          focusWare(id);
        }
      },
      el('b', {}, name),
      ...lines.map(l => el('small', {}, l)),
      el('span', { class: price ? 'cost' : '' }, tag)
    );
  }
  /** In another level: its own sea, its own ships. */
  function arrive(): void {
    audio.fanfare();
    view.sea = seaOf(progress);
    view.jumpTo(voyage);
    shop.scrollLeft = 0;
  }
  function levels(): HTMLElement[] {
    const next = progress.fleets.length;
    return [
      ...(next < LEVELS
        ? [
            offerOf(
              'level',
              'new',
              `+ Level ${next + 1}`,
              [seaOfLevel(next), 'Mehr Wale'],
              levelPrice(next),
              buyLevel,
              `Willkommen in Level ${next + 1}! Alles zählt 1000-fach.`
            )
          ]
        : []),
      ...progress.fleets.map((ships, i) =>
        offerOf(
          `level${i}`,
          'has',
          `Level ${i + 1}`,
          [
            seaOfLevel(i),
            `${ships.length} ${ships.length === 1 ? 'Schiff' : 'Schiffe'}`
          ],
          i === progress.at ? null : 0,
          p => travel(p, i),
          `Level ${i + 1}: ${seaOfLevel(i)}`,
          i === progress.at ? 'Hier bist du' : 'Hinfahren'
        )
      )
    ];
  }
  /** The fleet: first a new ship, then all there are, each to upgrade. */
  function harbour(): HTMLElement[] {
    const { at } = progress;
    const pay = (stage: number): string => coinsOf(payOf(stage, at));
    const ships = fleetOf(progress);
    const next = SHIPS[ships.length];
    return [
      ...(next
        ? [
            offerOf(
              'new',
              'new',
              '+ Neues Schiff',
              [next, `${pay(1)} alle ${TRIP} s`],
              SHIP_PRICE * scaleOf(at),
              buyShip,
              `${next} segelt los und bringt dir Geld!`
            )
          ]
        : []),
      ...ships.map((stage, i) => {
        const plus = STAGES[stage - 1];
        return offerOf(
          `ship${i}`,
          'has',
          `${SHIPS[i]!} ${stage}`,
          [
            `${pay(stage)} alle ${TRIP} s`,
            plus ? `+ ${plus}` : 'Höchste Stufe'
          ],
          stagePrice(stage, at),
          p => upgrade(p, i),
          `${SHIPS[i]!} ist jetzt Stufe ${stage + 1}: ${pay(stage + 1)} Münzen pro Fahrt!`
        );
      })
    ];
  }
  /** Keys go on with the same card or the next useful one. */
  function focusWare(id: string): void {
    const next =
      shop.querySelector<HTMLElement>(`[data-ware=${id}]:not(:disabled)`) ??
      shop.querySelector<HTMLElement>('.goods:not(:disabled)') ??
      (act.hidden ? null : act);
    next?.focus({ preventScroll: true });
  }
  let gone = 0;
  let fresh = 0;
  let rang = 0;
  /** Lets the ships of all levels sail on; who comes in brings coins. */
  function sail(secs: number): void {
    let got = 0;
    progress.fleets.forEach((ships, level) => {
      const trip = (trips[level] ??= new Fleet());
      for (const i of trip.pass(ships.length, secs))
        got += payOf(ships[i]!, level);
    });
    if (!got) return;
    save(p => (p.coins += got));
    // With many ships there is always one coming in: one sound for them all.
    const now = performance.now();
    if (now - rang > 1500) {
      rang = now;
      audio.coin(5);
      fresh = 0;
    }
    fresh += got;
    gain.textContent = `+${coinsOf(fresh)}`;
    gain.classList.add('show');
    clearTimeout(gone);
    gone = window.setTimeout(() => gain.classList.remove('show'), 1500);
    afford();
  }
  function purchase(w: Ware): void {
    let done = false;
    save(p => (done = buy(p, w.id)));
    if (done) {
      audio.coin(3);
      audio.clink();
      if (!ready(progress)) say(`${w.name} gekauft!`);
      else if (NEEDED.includes(w))
        say('Alles an Bord. Leinen los, Käpt’n!', 4000);
      else say(`${w.name} gekauft!`);
    }
    wares();
    show();
    focusWare(w.id);
  }
  /** The oil is sold as soon as the ship is in. */
  function land(): void {
    const { barrels } = progress;
    if (barrels) {
      let got = 0;
      save(p => (got = sell(p)));
      audio.fanfare();
      say(
        `${barrels} ${barrels === 1 ? 'Fass' : 'Fässer'} Öl verkauft: ${coinsOf(got)} Münzen!`,
        4000
      );
    } else if (!ready(progress))
      say('Kauf Schiff, Harpunier und Ruderboot.', 5000);
    wares();
  }

  // --- What there is to do now ---------------------------------------------------------

  let shown = '';
  /** Keeps the buttons in step with the voyage. */
  function show(): void {
    const { phase, harpoon } = voyage;
    const now = [
      phase,
      phase === 'hunt' && harpoon,
      progress.coins,
      progress.barrels,
      progress.own.length,
      progress.at
    ].join();
    if (now === shown) return;
    shown = now;
    coins.textContent = coinsOf(progress.coins);
    oil.textContent = `${progress.barrels}/${roomOf(progress)}`;
    const text =
      phase === 'pier'
        ? ready(progress)
          ? 'Ablegen'
          : ''
        : phase === 'sight'
          ? 'Boot zu Wasser!'
          : phase === 'ready'
            ? 'Ins Boot springen!'
            : phase === 'hunt' && harpoon === 'empty'
              ? 'Harpune laden'
              : '';
    act.textContent = text;
    act.hidden = !text;
    home.hidden = phase !== 'sail';
    shop.hidden = phase !== 'pier';
    tabs.hidden = phase !== 'pier' || !ready(progress);
    if (document.activeElement === act || document.activeElement === home)
      (document.activeElement as HTMLElement).blur();
  }
  /** The next thing a captain does: button, space bar and enter. */
  function doIt(): void {
    if (state !== 'play') return;
    switch (voyage.phase) {
      case 'pier':
        if (!voyage.setSail()) break;
        view.sea = seaOf(progress);
        audio.whoosh();
        say(
          `${SEAS[view.sea]!}: ${touch ? 'Halte den Finger rechts vom Schiff.' : 'Halte rechts die Maus oder den Pfeil gedrückt.'}`,
          5000
        );
        break;
      case 'sight':
        voyage.lower();
        audio.squash();
        note.classList.remove('show');
        break;
      case 'ready':
        voyage.jump();
        audio.jump();
        note.classList.remove('show');
        break;
      case 'hunt':
        voyage.load();
    }
  }

  // --- Title and pause ------------------------------------------------------------------

  function title(): void {
    state = 'title';
    // Oil on board waits for the pier; the game always starts there.
    voyage = new Voyage(trainer, () => progress);
    view.own = progress.own;
    view.barrels = progress.barrels;
    view.sea = seaOf(progress);
    view.jumpTo(voyage);
    hud.hidden = true;
    ask('');
    audio.play(SONG);
    audio.hush(false);
    const { whales, moby } = progress;
    const go = el(
      'button',
      { type: 'button', class: 'go', onclick: begin },
      'An den Steg'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        el('h1', {}, 'Wal in Sicht!'),
        el(
          'p',
          {},
          'Du bist Kapitän. Kauf dir ein Schiff, such Wale und triff das richtige Ergebnis!'
        ),
        go,
        whales
          ? el(
              'p',
              { class: 'help' },
              `${whales} ${whales === 1 ? 'Wal' : 'Wale'} getroffen${moby ? `, Moby Dick ${moby} Mal begegnet` : ''}.`
            )
          : null,
        el(
          'p',
          { class: 'age' },
          el('b', {}, 'Ab 8 Jahren. '),
          'Für Eltern: In diesem Spiel werden Wale gejagt, wie in der Geschichte von Moby Dick um 1840. Alles ist als Zeichentrick gezeigt.'
        ),
        missedList(trainer),
        el(
          'button',
          { type: 'button', class: 'quiet', onclick: () => app.exit() },
          'Zurück zur Übersicht'
        )
      )
    );
    go.focus({ preventScroll: true });
  }
  function begin(): void {
    audio.unlock();
    // Another tab may have been shopping.
    store.reload();
    save(() => {});
    trainer = app.trainer();
    voyage = new Voyage(trainer, () => progress);
    view.sea = seaOf(progress);
    view.jumpTo(voyage);
    state = 'play';
    panel.replaceChildren();
    hud.hidden = false;
    shown = '';
    land();
    show();
    (document.activeElement as HTMLElement | null)?.blur();
  }
  function pause(): void {
    if (state !== 'play') return;
    state = 'pause';
    still();
    audio.hush(true);
    const on = el(
      'button',
      { type: 'button', class: 'go', onclick: resume },
      'Weiterfahren'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        el('h2', {}, 'Pause'),
        on,
        el(
          'button',
          { type: 'button', class: 'quiet', onclick: title },
          'Aufhören'
        ),
        el('p', { class: 'help' }, 'Münzen und Fässer sind gespeichert.')
      )
    );
    on.focus();
  }
  function resume(): void {
    state = 'play';
    audio.hush(false);
    panel.replaceChildren();
  }

  // --- What happens ----------------------------------------------------------------------

  function react(): void {
    for (const e of voyage.events.splice(0)) {
      switch (e.is) {
        case 'sight':
          audio.fanfare();
          say(
            e.moby
              ? 'Der weiße Wal! Moby Dick! Schnell, das Boot!'
              : progress.at
                ? 'Wale in Sicht! Schnell, das Boot zu Wasser!'
                : 'Wal in Sicht! Schnell, das Boot zu Wasser!',
            6000
          );
          break;
        case 'dived':
          audio.squash();
          say('Abgetaucht! Der nächste Wal kommt bestimmt.', 3500);
          break;
        case 'splash':
          audio.bump();
          say(
            `${touch ? 'Tippe' : 'Klick'} auf den Harpunier und spring ins Boot!`,
            6000
          );
          break;
        case 'aboard':
        case 'empty':
          ask('');
          say(
            touch
              ? 'Tippe auf das Boot und lade die Harpune.'
              : 'Rechtsklick lädt die Harpune.',
            6000
          );
          break;
        case 'loaded':
          audio.clink();
          ask(`${e.task.a} · ${e.task.b}`);
          say('Triff das richtige Ergebnis!', 2500);
          break;
        case 'throw':
          audio.whoosh();
          break;
        case 'right': {
          audio.bump();
          audio.right(Math.max(0, e.streak - 1));
          view.stars(e.whale);
          // A right answer is a gust for the whole fleet.
          sail(GUST);
          const { a, b, result } = voyage.task!;
          ask(`${a} · ${b} = ${result}`, 'good');
          if (voyage.moby) {
            say(`Treffer ${voyage.round} von ${voyage.rounds}!`);
            break;
          }
          let got = 0;
          save(p => (got = stow(p, e.barrels)));
          say(
            `${got} ${got === 1 ? 'Fass' : 'Fässer'} Öl!${e.streak > 2 ? ` Schon ${e.streak} Treffer in Folge!` : ''}`
          );
          break;
        }
        case 'wrong': {
          audio.wrong();
          view.splash(e.whale);
          const { a, b, result } = e.task;
          ask(`${a} · ${b} = ${result}`, 'learn');
          say(`Platsch, nass! Triff jetzt die ${result}.`, 3500);
          break;
        }
        case 'moby': {
          audio.fanfare();
          const gift = coinsOf(MOBY_COINS * scaleOf(progress.at));
          save(p => {
            p.moby++;
            p.since = 0;
            p.coins += MOBY_COINS * scaleOf(p.at);
          });
          say(`Moby Dick entwischt! Er lässt dir ${gift} Münzen da.`, 5000);
          break;
        }
        case 'back':
          ask('');
          if (voyage.full) say('Der Laderaum ist voll. Ab zum Hafen!', 6000);
          else if (!voyage.moby) say('Zurück an Bord. Weiter geht’s!');
          break;
        case 'docked':
          still();
          land();
      }
    }
  }

  // --- Steering ----------------------------------------------------------------------------

  const held = new Set<string>();
  let finger = -1;
  let pull = 0;
  function still(): void {
    held.clear();
    finger = -1;
    pull = 0;
  }
  const CHOICE = { left: 0, up: 1, right: 2, down: -1 };
  const keydown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state === 'play') pause();
      else if (state === 'pause') resume();
      else if (e.code === 'Escape') app.exit();
      return;
    }
    if (state !== 'play') return;
    if (e.code === 'Space' || e.code === 'Enter') {
      // A selected button does what it says.
      if ((e.target as Element).closest?.('button')) return;
      e.preventDefault();
      if (!e.repeat) doIt();
      return;
    }
    if (e.code === 'KeyH') return voyage.goHome();
    const digit = /^(?:Digit|Numpad)([123])$/.exec(e.code);
    const move = moveOf(e);
    if (!digit && !move) return;
    e.preventDefault();
    if (move === 'left' || move === 'right') held.add(e.code);
    if (!e.repeat && voyage.phase === 'hunt')
      voyage.fire(digit ? Number(digit[1]) - 1 : CHOICE[move!]);
  };
  const keyup = (e: KeyboardEvent): void => void held.delete(e.code);
  const steerTo = (x: number): void => {
    pull =
      x > root.clientWidth * (root.clientWidth < 600 ? 0.4 : 0.36) ? 1 : -1;
  };
  const press = (e: PointerEvent): void => {
    if (state !== 'play') return;
    const at = root.getBoundingClientRect();
    const x = e.clientX - at.left;
    const spot = view.spot(voyage, x, e.clientY - at.top);
    // On a Mac, control and a click are a right click.
    const second = e.button === 2 || (e.button === 0 && e.ctrlKey);
    switch (voyage.phase) {
      case 'sail':
        if (second) break;
        finger = e.pointerId;
        canvas.setPointerCapture(finger);
        steerTo(x);
        break;
      case 'sight':
      case 'ready':
        if (spot === 'boat') doIt();
        break;
      case 'hunt':
        if (voyage.harpoon === 'empty') {
          if (second || (e.pointerType !== 'mouse' && spot === 'boat'))
            voyage.load();
          else if (e.pointerType === 'mouse')
            say('Erst laden: mit der rechten Maustaste.');
        } else if (!second && typeof spot === 'number') voyage.fire(spot);
    }
  };
  const drag = (e: PointerEvent): void => {
    if (e.pointerId === finger)
      steerTo(e.clientX - root.getBoundingClientRect().left);
  };
  const lift = (e: PointerEvent): void => {
    if (e.pointerId !== finger) return;
    finger = -1;
    pull = 0;
  };
  const noMenu = (e: Event): void => e.preventDefault();
  canvas.addEventListener('pointerdown', press);
  canvas.addEventListener('pointermove', drag);
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  root.addEventListener('contextmenu', noMenu);
  document.addEventListener('keydown', keydown);
  document.addEventListener('keyup', keyup);
  const unaway = away(pause);

  /** Another tab has saved. */
  const elsewhere = (): void => {
    progress = store.game(id, readProgress);
    if (state === 'title') title();
    else save(() => {});
  };
  addEventListener('storage', elsewhere);

  let dpr = 1;
  const unfit = fit(canvas, (w, h, d) => {
    dpr = d;
    view.size(w, h);
    view.bottom = h < 560 ? 54 : 90;
    view.draw(ctx, voyage, dpr);
  });
  const stop = loop(
    () => {
      if (state !== 'play') return;
      const keys = [...held].reduce(
        (n, code) => n + (['ArrowLeft', 'KeyA'].includes(code) ? -1 : 1),
        0
      );
      voyage.steer = Math.sign(keys || pull);
      voyage.step();
      react();
      sail(1 / 60);
      view.fleet = fleetOf(progress).map((stage, i) => ({
        way: trips[progress.at]?.way(i) ?? 0,
        stage,
        color: i
      }));
      if (voyage.harpoon === 'loaded' && voyage.ht === 1 && voyage.missed)
        ask(`${voyage.task!.a} · ${voyage.task!.b}`);
      show();
    },
    () => {
      if (state !== 'pause') view.draw(ctx, voyage, dpr);
    }
  );
  title();
  if (import.meta.env.DEV)
    Object.assign(window, { walfang: { voyage: () => voyage, view } });

  return () => {
    stop();
    unfit();
    clearTimeout(timer);
    clearTimeout(gone);
    audio.play(null);
    root.removeEventListener('contextmenu', noMenu);
    document.removeEventListener('keydown', keydown);
    document.removeEventListener('keyup', keyup);
    removeEventListener('storage', elsewhere);
    unaway();
  };
}

const walfang: Game = {
  id: 'walfang',
  order: 60,
  title: 'Wal in Sicht!',
  about:
    'Kauf ein Schiff und such Wale. Die Harpune trifft nur das richtige Ergebnis. Ab 8 Jahren.',
  cover(c, w, h) {
    const own: Item[] = ['ship', 'harpooner', 'boat'];
    const task = { a: 7, b: 8, result: 56, key: '7x8' };
    const v = new Voyage(
      { next: () => task, answer: () => true },
      () => readProgress({ own }),
      () => 0.4
    );
    v.phase = 'sight';
    v.x = 30;
    v.patience = 900;
    const view = new View();
    view.calm = true;
    view.own = own;
    view.barrels = 12;
    view.size(w, h);
    view.jumpTo(v);
    view.cover = true;
    view.draw(c, v, c.getTransform().a);
  },
  mount
};
export default walfang;
