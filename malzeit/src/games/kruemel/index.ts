import type { App, Game } from '../../core/app.ts';
import type { Song } from '../../core/audio.ts';
import { missedList } from '../../core/parts.ts';
import type { Trainer } from '../../core/tasks.ts';
import { away, el, fit, loop, offer } from '../../core/ui.ts';
import { ROLES, single, THINGS } from './costume.ts';
import { photo, PLACES, secret } from './photo.ts';
import { BEAM, CUSHION, GIFT, LEVELS, NEST, Raid, SLOTS } from './sim.ts';
import { View } from './view.ts';
import './style.css';

const SONG: Song = {
  bpm: 104,
  chords: [
    [2, 5, 9],
    [7, 11, 14],
    [0, 4, 7],
    [9, 12, 16],
    [2, 5, 9],
    [7, 11, 14],
    [0, 4, 7],
    [0, 4, 7]
  ],
  // prettier-ignore
  tune: [
    14, null, 14, 17, 21, null, 17, null,
    19, null, 19, 17, 14, null, 11, null,
    12, null, 16, 19, 24, null, 19, null,
    21, null, null, 16, 21, null, null, null,
    14, null, 14, 17, 21, null, 17, null,
    23, null, 21, 19, 17, null, 14, null,
    12, null, 16, 19, 16, null, 14, null,
    12, null, null, null, 12, null, null, null
  ],
  voice: 'triangle',
  beat: 'sneak'
};

/** While the cat hunts: the same tune, breathless. */
const HUNT: Song = {
  bpm: 164,
  chords: [
    [2, 5, 9],
    [2, 5, 9],
    [10, 14, 17],
    [9, 13, 16]
  ],
  // prettier-ignore
  tune: [
    14, 14, 17, 14, 21, 14, 17, 14,
    14, 14, 17, 14, 22, 21, 17, 14,
    22, 22, 26, 22, 21, 17, 14, 17,
    21, 21, 25, 21, 19, 16, 13, 16
  ],
  voice: 'triangle',
  beat: 'groove'
};
/** All together now: the ants march off with the cat. */
const MARCH: Song = {
  bpm: 112,
  chords: [
    [0, 4, 7],
    [7, 11, 14],
    [0, 4, 7],
    [5, 9, 12]
  ],
  // prettier-ignore
  tune: [
    12, null, 12, 16, 19, null, 19, null,
    17, null, 14, null, 11, null, null, null,
    12, null, 16, 19, 24, null, 19, null,
    21, null, 17, null, 12, null, null, null
  ],
  voice: 'square',
  beat: 'bounce'
};

interface Progress {
  /** Stars for each blanket, 0 while it was never finished. */
  stars: number[];
  /** All ants that ever moved in. */
  colony: number;
  /** Most biscuits ever brought home at once. */
  tower: number;
  /** What the cat has worn so far, see `THINGS`. */
  things: number[];
}
const count = (n: unknown): number =>
  typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
export const readProgress = (d: Record<string, unknown>): Progress => {
  const list: unknown[] = Array.isArray(d.stars) ? d.stars : [];
  const things: unknown[] = Array.isArray(d.things) ? d.things : [];
  return {
    stars: LEVELS.map((_, i) =>
      [1, 2, 3].includes(list[i] as number) ? (list[i] as number) : 0
    ),
    colony: count(d.colony),
    tower: count(d.tower),
    things: THINGS.map((_, i) => i).filter(i => things.includes(i))
  };
};
/** What is new on each blanket. */
const TRICKS = [
  'Mops leuchtet mit den Augen!',
  'Vorsicht, die Limo kippt!',
  'Hier krabbeln freche Käfer!',
  'Zieh die Maus auf!',
  'Mops schlafwandelt!'
];
/** The four things of a blanket, or -1 for those still missing. */
const wardrobe = (level: number, things: readonly number[]): number[] =>
  Array.from({ length: SLOTS }, (_, i) => level * SLOTS + i).map(t =>
    things.includes(t) ? t : -1
  );
/** The four things in a row, with question marks for those to come. */
function rail(level: number, things: readonly number[]): HTMLElement {
  const all = wardrobe(level, things);
  const n = all.filter(t => t >= 0).length;
  return el(
    'div',
    {
      class: 'rail',
      role: 'img',
      'aria-label': `${n} von ${SLOTS} Sachen gefunden`
    },
    ...all.map(t => {
      const p = el('canvas', { width: 112, height: 112 });
      const c = p.getContext('2d')!;
      if (t < 0) secret(c, 112, 112);
      else {
        c.translate(56, 56);
        c.scale(34, 34);
        single(c, t);
      }
      return p;
    })
  );
}
/** A sharp picture for the album; `level` below 0 is still secret. */
function picture(
  level: number,
  w: number,
  h: number,
  worn: readonly number[] = []
): HTMLCanvasElement {
  const p = el('canvas', {
    class: 'photo',
    width: w * 2,
    height: h * 2,
    'aria-hidden': 'true'
  });
  const c = p.getContext('2d')!;
  if (level < 0) secret(c, w * 2, h * 2);
  else photo(c, w * 2, h * 2, level, worn);
  return p;
}
const starline = (n: number): string => '★'.repeat(n) + '☆'.repeat(3 - n);

function mount(root: HTMLElement, app: App): () => void {
  const { audio, store } = app;
  let progress = store.game('kruemel', readProgress);
  const view = new View();
  let trainer: Trainer = app.trainer();
  const open = (): number => {
    const n = progress.stars.indexOf(0);
    return n < 0 ? LEVELS.length - 1 : n;
  };
  let level = open();
  const lay = (n: number): Raid =>
    new Raid(n, trainer, Math.random, progress.things, progress.stars[n]! > 0);
  let raid = lay(level);
  view.level(level);
  let state: 'title' | 'play' | 'pause' | 'end' = 'title';

  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const question = el('div', { class: 'question', role: 'status' });
  const note = el('div', { class: 'note', role: 'status' });
  const loot = el('span', { class: 'count loot' });
  const team = el('span', { class: 'count' });
  const hud = el(
    'div',
    { class: 'hud', hidden: true },
    el(
      'div',
      { class: 'hudrow' },
      loot,
      el(
        'div',
        { class: 'hudright' },
        team,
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
      )
    ),
    question,
    note
  );
  const panel = el('div', { class: 'panelwrap' });
  root.append(canvas, hud, panel);

  let timer = 0;
  function say(text: string, ms = 1800, look = ''): void {
    note.textContent = text;
    note.className = `note show ${look}`;
    clearTimeout(timer);
    timer = window.setTimeout(() => note.classList.remove('show'), ms);
  }
  function ask(text: string, look = ''): void {
    question.textContent = text;
    question.className = `question ${text ? 'show' : ''} ${look}`;
  }
  const askNow = (): void => ask(`${raid.task.a} · ${raid.task.b}`);
  const touch = matchMedia('(pointer: coarse)').matches;
  view.touch = touch;
  function hudNow(): void {
    loot.textContent = `${raid.brought} / ${raid.level.goal}`;
    team.textContent = `${raid.ants} ${raid.ants === 1 ? 'Ameise' : 'Ameisen'}`;
  }

  function title(): void {
    state = 'title';
    hud.hidden = true;
    audio.play(SONG);
    audio.hush(false);
    const last = open();
    level = Math.min(level, last);
    const picks = LEVELS.map((l, i) =>
      el(
        'button',
        {
          type: 'button',
          class: 'choice',
          disabled: i > last,
          'aria-pressed': String(i === level),
          onclick: () => {
            level = i;
            raid = lay(level);
            view.level(level);
            picks.forEach((b, k) =>
              b.setAttribute('aria-pressed', String(k === level))
            );
          }
        },
        picture(
          progress.stars[i] ? i : -1,
          128,
          72,
          wardrobe(i, progress.things)
        ),
        el(
          'span',
          {},
          el('b', {}, l.name),
          el(
            'small',
            {},
            i > last
              ? 'noch zu'
              : progress.stars[i]
                ? `${starline(progress.stars[i]!)}  ${
                    wardrobe(i, progress.things).filter(t => t >= 0).length
                  } von ${SLOTS} Sachen`
                : TRICKS[i]!
          )
        )
      )
    );
    const go = el(
      'button',
      { type: 'button', class: 'go', onclick: () => begin(level) },
      'Los geht’s'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        el('h1', {}, 'Krümelklau'),
        el(
          'p',
          {},
          'Stapel die richtigen Kekse und trag sie ins Nest. Kommt das Licht von Kater Mops, bleib stehen!'
        ),
        el('div', { class: 'choices places' }, ...picks),
        go,
        progress.colony
          ? el(
              'p',
              { class: 'help' },
              `In deinem Volk leben ${progress.colony} Ameisen.${
                progress.tower > 1
                  ? ` Höchster Turm: ${progress.tower} Kekse.`
                  : ''
              }`
            )
          : null,
        el(
          'p',
          { class: 'help touchonly' },
          'Halte den Finger dorthin, wo die Ameise laufen soll. Loslassen heißt stehen bleiben.'
        ),
        el(
          'p',
          { class: 'help keysonly' },
          'Laufe mit den Pfeiltasten oder klicke das Ziel an.'
        ),
        el(
          'button',
          { type: 'button', class: 'quiet', onclick: () => app.exit() },
          'Zurück zur Übersicht'
        )
      )
    );
    panel.scrollTop = 0;
    go.focus({ preventScroll: true });
  }

  function begin(n: number): void {
    audio.unlock();
    level = n;
    trainer = app.trainer();
    raid = lay(level);
    raid.events = [];
    view.level(level);
    held.clear();
    state = 'play';
    panel.replaceChildren();
    hud.hidden = false;
    askNow();
    audio.play(SONG);
    paused = breath = 0;
    told = false;
    lessons = 100;
    say('Hol den richtigen Keks!', 3500);
    hudNow();
    (document.activeElement as HTMLElement | null)?.blur();
  }

  function pause(): void {
    if (state !== 'play') return;
    state = 'pause';
    audio.hush(true);
    const on = el(
      'button',
      { type: 'button', class: 'go', onclick: () => resume() },
      'Weiterkrabbeln'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        el('h2', {}, 'Pause'),
        on,
        el(
          'button',
          { type: 'button', class: 'quiet', onclick: () => title() },
          'Aufhören'
        )
      )
    );
    on.focus();
  }
  function resume(): void {
    held.clear();
    waits = false;
    state = 'play';
    audio.hush(false);
    panel.replaceChildren();
  }

  /** Saves a finished blanket, once, before the ants march off: the child may
   * leave while they do. */
  function win(): void {
    progress = store.update('kruemel', readProgress, p => {
      p.stars[level] = Math.max(p.stars[level]!, raid.stars);
      p.colony += raid.ants;
      p.tower = Math.max(p.tower, raid.tower);
      p.things = [...new Set([...p.things, ...raid.gained])];
    });
  }

  function end(): void {
    state = 'end';
    const { stars } = raid;
    const got = wardrobe(level, progress.things).filter(t => t >= 0).length;
    hud.hidden = true;
    audio.play(SONG);
    audio.fanfare();
    audio.meow();
    const more = level < LEVELS.length - 1;
    const next = el(
      'button',
      {
        type: 'button',
        class: 'go',
        onclick: () => begin(more ? level + 1 : level)
      },
      more ? 'Nächste Decke' : 'Noch einmal'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        el('h2', {}, 'Mops ist weg!'),
        picture(level, 320, 176, raid.worn),
        el('p', {}, PLACES[level]!),
        rail(level, progress.things),
        el(
          'p',
          { class: 'help' },
          got === SLOTS
            ? `Alles beisammen: ${ROLES[level]!}!`
            : raid.tower < GIFT
              ? `Bring ${GIFT} Kekse auf einmal heim, dann zieht ihr ihm mehr an!`
              : 'Höherer Turm, mehr Sachen! Was fehlt ihm noch?'
        ),
        el(
          'p',
          {
            class: 'stars',
            role: 'img',
            'aria-label': `${stars} von 3 Sternen`
          },
          starline(stars)
        ),
        missedList(trainer),
        next,
        el(
          'dl',
          { class: 'sums' },
          ...(
            [
              ['Mops ist weg', true],
              [`Turm mit ${GIFT} Keksen`, raid.tower >= GIFT],
              ['Nie erwischt, kaum Patzer', raid.neat]
            ] as const
          ).map(([what, ok]) =>
            el(
              'div',
              {},
              el('dt', {}, what),
              el('dd', { class: 'star' }, ok ? '★' : '☆')
            )
          ),
          el(
            'div',
            {},
            el('dt', {}, 'Neu im Volk'),
            el('dd', {}, `${raid.ants} Ameisen`)
          )
        ),
        el(
          'button',
          { type: 'button', class: 'quiet', onclick: () => title() },
          'Andere Decke'
        )
      )
    );
    offer(next);
  }

  let streak = 0;
  /** Counts steps left out, and steps that may still be slow in this hunt. */
  let paused = 0;
  let breath = 0;
  /** The choice between home and one more was explained. */
  let told = false;
  /** Slow steps left for whoever sees the light for the first time. */
  let lessons = 0;
  /** What to look for, as long as the solution of a mistake is needed. */
  const search = (): string => `Such die ${raid.task.result}!`;
  const searching = (): boolean => raid.open && raid.missed;
  /** The sign on the blanket says the same without words. */
  function warn(): void {
    if (!raid.watched) {
      if (raid.home) say('Zu spät, Mops! Alles daheim.', 2200);
      return;
    }
    // After a mistake the solution stays, there is time to read it now.
    if (searching()) say(search(), 9000, 'alarm');
    else if (raid.cat.mood === 'peeks')
      say('Steh still im Licht!', 9000, 'alarm');
    else say(touch ? 'Psst! Loslassen!' : 'Psst! Stehen!', 9000, 'alarm');
  }
  function react(): void {
    for (const e of raid.events.splice(0)) {
      switch (e.is) {
        case 'task':
          askNow();
          break;
        case 'pick':
          audio.right(e.clean ? streak++ : (streak = 0));
          ask(`${raid.task.a} · ${raid.task.b} = ${raid.task.result}`, 'good');
          view.burst(raid, ['#f5c878', '#93c83e', '#fff8e4'], 14);
          // What it says about the cat matters more now.
          // While it sniffs at a cup, walking on is safe.
          if (raid.watched && raid.cat.mood !== 'sniffs') warn();
          if (raid.watched || raid.cat.mood === 'hunts') break;
          if (raid.left === 0) say('Das sind alle! Ab ins Nest!', 2600);
          else if (!told) {
            told = true;
            say(
              raid.gift
                ? `Mit ${raid.gift} gibt es was Lustiges!`
                : 'Ab ins Nest? Oder noch einen?',
              3400
            );
          } else if (raid.gift === e.pile)
            say('Heim damit! Überraschung!', 2200);
          else if (e.pile > 2) say(`${e.pile} Kekse auf dem Rücken!`, 1500);
          else note.classList.remove('show');
          break;
        case 'wrong':
          streak = 0;
          audio.wrong();
          ask(`${e.task.a} · ${e.task.b} = ${e.task.result}`, 'learn');
          say(
            raid.phase === 'carry'
              ? `Pst! Er mag lieber die ${e.task.result}.`
              : `Zerbröselt! ${search()}`,
            2800
          );
          view.burst(e.at, ['#d9983f', '#f5c878'], 18);
          if (raid.phase === 'carry') audio.play(null);
          break;
        case 'home':
          audio.fanfare();
          view.burst(
            NEST,
            ['#ffd36b', '#d8402f', '#93c83e', '#fff8e4'],
            20 + e.pile * 12
          );
          if (e.pile > 1) say(`${e.pile} auf einmal! +${e.ants} Ameisen`, 2400);
          else if (e.ants) say('Eine Ameise läuft jetzt mit!');
          break;
        case 'dress':
          audio.jump();
          view.dress(e.thing, raid.phase === 'lift' ? raid : NEST);
          say(
            e.fresh ? `Für Mops: ${THINGS[e.thing]!}!` : 'Mops zieht sich um!',
            3000
          );
          break;
        case 'sugar':
          audio.coin(raid.sugar);
          break;
        case 'stir':
          // Like the game with the music: when it stops, nobody moves.
          audio.play(null);
          audio.tick();
          warn();
          break;
        case 'dream':
          audio.play(SONG);
          audio.pop();
          say(searching() ? search() : 'Hatschi! Nur geträumt.', 1700);
          break;
        case 'peek':
          audio.clink();
          warn();
          break;
        case 'rest':
          audio.tick();
          if (raid.watched && !searching() && !raid.moving)
            say(raid.cup ? 'Nur ein Becher?' : 'Nur ein Keks?', 9000, 'alarm');
          break;
        case 'blink':
          audio.tick();
          if (!searching()) say('Halt! Er guckt noch mal!', 9000, 'alarm');
          break;
        case 'phew':
          audio.play(SONG);
          audio.pop();
          say(searching() ? search() : 'Puh! Er schläft weiter.', 1500);
          if (raid.open && !raid.missed) askNow();
          break;
        case 'sniff':
          audio.tick();
          say('Schnüff! Nur ein Becher?', 2400, 'alarm');
          break;
        case 'whir':
          audio.play(SONG);
          audio.whoosh();
          say('Mops jagt die Maus! Lauf!', 2600);
          break;
        case 'seen':
          audio.play(HUNT);
          audio.meow();
          breath = 45;
          say('Er hat dich gesehen! Lauf!', 1800, 'alarm');
          break;
        case 'escaped':
          audio.play(SONG);
          if (raid.dry)
            say(e.close ? 'Entwischt! Das war knapp!' : 'Entwischt!', 2000);
          break;
        case 'caught':
          audio.bump();
          audio.squash();
          streak = 0;
          view.burst(raid, ['#d9983f', '#fff0d6', '#f5c878'], 16 + 8 * e.pile);
          say(
            // The first time it takes the star for a clean theft as well.
            raid.caught === 1 && raid.mistakes + raid.washed <= 2
              ? `Mampf! ${e.pile > 1 ? `${e.pile} Kekse` : 'Keks'} und Stern weg!`
              : e.pile > 1
                ? `Mampf! ${e.pile} Kekse sind weg.`
                : 'Mampf! Der Keks ist weg.',
            2800
          );
          audio.play(SONG);
          break;
        case 'warn':
          audio.clink();
          say('Die Limo kippt! In Deckung!', 3400, 'alarm');
          break;
        case 'flood':
          audio.whoosh();
          break;
        case 'washed':
          audio.squash();
          streak = 0;
          say('Platsch! Zurück ins Nest.', 2600);
          break;
        case 'bump':
          audio.bump();
          say(e.lost ? 'Autsch! Ein Keks ist weg.' : 'Autsch, ein Käfer!');
          break;
        case 'big':
          audio.play(SONG);
          ask('');
          say('Und jetzt holt ihr den Kater!', 9000);
          break;
        case 'clear':
          audio.pop();
          view.burst(e.at, ['#fff8e4', '#a9dbe4', '#f5c878'], 9);
          break;
        case 'lift':
          audio.play(MARCH);
          audio.jump();
          // What it gets to wear comes right after this.
          if (!raid.bare) say('Hau ruck!', 1400);
          view.burst(CUSHION, ['#a57abb', '#ffd36b', '#fff8e4'], 24);
          break;
        case 'lull':
          audio.play(MARCH);
          break;
        case 'treat':
          audio.right(streak++);
          ask(`${raid.task.a} · ${raid.task.b} = ${raid.task.result}`, 'good');
          view.burst(raid, ['#f5c878', '#d9983f', '#ee6f8f'], 20);
          say(
            [
              'Tief und fest. Raus mit ihm!',
              'Noch einer, dann ist Ruhe.',
              'Er schmatzt und schläft.'
            ][raid.meals - e.count]!,
            2200
          );
          break;
        case 'parade':
          win();
          ask('');
          audio.fanfare();
          view.burst(NEST, ['#ffd36b', '#d8402f', '#93c83e', '#fff8e4'], 44);
          say('Und tschüss, Mops!', 2600);
          break;
        case 'done':
          end();
      }
    }
  }

  // --- Steering -----------------------------------------------------------------

  /** The light is on the ant, or closer to it than this. */
  const near = (gap: number): boolean => {
    const { cat, x, y } = raid;
    const off = Math.atan2(y - cat.y, x - cat.x) - cat.beam;
    return (
      cat.mood === 'peeks' &&
      Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < BEAM + gap
    );
  };
  const held = new Set<string>();
  const DIRS: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    KeyA: [-1, 0],
    ArrowRight: [1, 0],
    KeyD: [1, 0],
    ArrowUp: [0, -1],
    KeyW: [0, -1],
    ArrowDown: [0, 1],
    KeyS: [0, 1]
  };
  const keydown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state === 'play') pause();
      else if (state === 'pause') resume();
      else if (e.code === 'Escape') app.exit();
      return;
    }
    if (state !== 'play' || !(e.code in DIRS)) return;
    e.preventDefault();
    held.add(e.code);
    raid.aim = null;
  };
  const keyup = (e: KeyboardEvent): void => void held.delete(e.code);
  let finger = -1;
  let spot = { x: 0, y: 0 };
  let since = 0;
  /** The finger lies there, but the ant had better not walk yet. */
  let waits = false;
  /** It came down to stop the ant. */
  let brakes = false;
  /** Steps without any light near the waiting ant. */
  let dark = 0;
  const point = (e: PointerEvent): void => {
    if (e.type === 'pointerdown') {
      if (state !== 'play') return;
      const at = root.getBoundingClientRect();
      const to = view.at(e.clientX - at.left, e.clientY - at.top);
      // A tap while the cat is awake stops an ant on its way.
      brakes =
        raid.watched &&
        (raid.moving || Math.hypot(to.x - raid.x, to.y - raid.y) < 2);
      raid.aim = null;
      // A finger that comes down in the light waits until the light is gone.
      waits = brakes || (raid.watched && raid.lit);
      dark = 0;
      since = performance.now();
      finger = e.pointerId;
      canvas.setPointerCapture(finger);
    }
    if (e.pointerId !== finger) return;
    const b = root.getBoundingClientRect();
    spot = { x: e.clientX - b.left, y: e.clientY - b.top };
    if (!waits) raid.aim = view.at(spot.x, spot.y);
  };
  // After a tap the ant walks there; a finger that was held steers, and
  // letting go stops. While the cat is awake it always does, however short the
  // touch was.
  const lift = (e: PointerEvent): void => {
    if (e.pointerId !== finger) return;
    finger = -1;
    const tapped = performance.now() - since <= 260;
    if (waits || brakes || raid.awake || !tapped) raid.aim = null;
    if (tapped && raid.awake && !raid.watched && raid.cat.mood !== 'peeks')
      say(touch ? 'Lass den Finger drauf!' : 'Halte die Maustaste fest!', 1500);
    waits = brakes = false;
  };
  canvas.addEventListener('pointerdown', point);
  canvas.addEventListener('pointermove', point);
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  document.addEventListener('keydown', keydown);
  document.addEventListener('keyup', keyup);
  const back = away(() => {
    held.clear();
    finger = -1;
    waits = false;
    raid.aim = null;
    pause();
  });

  let dpr = 1;
  const unfit = fit(canvas, (w, h, d) => {
    dpr = d;
    view.size(w, h, h < 520 ? 84 : 128);
    hud.classList.toggle('beside', view.side > 0);
    hud.style.setProperty('--side', `${view.side}px`);
    view.draw(ctx, raid, dpr);
  });
  const stop = loop(
    () => {
      if (state !== 'play') return;
      raid.dx = raid.dy = 0;
      for (const k of held) {
        raid.dx += DIRS[k]![0];
        raid.dy += DIRS[k]![1];
      }
      // Goes on when the light has moved on, or the cat sleeps again.
      if (waits) {
        const safe = raid.cat.mood === 'peeks' ? !near(0.25) : !raid.watched;
        dark = safe ? dark + 1 : 0;
        if (dark > (brakes ? 36 : 12)) waits = false;
      }
      // The blanket may move under a resting finger.
      if (finger >= 0 && !waits) raid.aim = view.at(spot.x, spot.y);
      // For a moment everything gets slow when the paw is almost there.
      const { cat } = raid;
      if (
        cat.mood === 'hunts' &&
        breath > 0 &&
        Math.hypot(cat.x - raid.x, cat.y - raid.y) < 3
      ) {
        if (++paused % 3) return;
        breath--;
      }
      // The first light on the first blanket comes slowly, so that everybody
      // sees what it means before anything happens.
      if (
        level === 0 &&
        lessons > 0 &&
        raid.pile.length > 0 &&
        raid.moving &&
        !raid.dry &&
        near(0.08)
      ) {
        if (++paused % 4) return;
        lessons--;
      }
      raid.step();
      react();
      hudNow();
    },
    () => {
      if (state !== 'pause') view.draw(ctx, raid, dpr);
    }
  );
  title();
  if (import.meta.env.DEV)
    Object.assign(window, { kruemel: { raid: () => raid, view } });

  return () => {
    stop();
    unfit();
    clearTimeout(timer);
    audio.play(null);
    document.removeEventListener('keydown', keydown);
    document.removeEventListener('keyup', keyup);
    back();
  };
}

const kruemel: Game = {
  id: 'kruemel',
  order: 40,
  title: 'Krümelklau',
  about:
    'Ameisen plündern ein Picknick. Stapel die richtigen Kekse, steh still im Licht des Katers und zieh ihm lustige Sachen an.',
  cover(c, w, h) {
    let n = 0.3;
    const raid = new Raid(
      1,
      {
        next: () => ({ a: 4, b: 9, result: 36, key: '4x9' }),
        answer: () => true
      },
      () => (n = (n * 7.13 + 0.37) % 1)
    );
    // A small scene in the middle of the blanket.
    raid.things = [{ x: 3.6, y: 9.5, r: 1.5, look: 3 }];
    const cup = { x: 16, y: 13.4 };
    raid.cups = [{ ...cup, home: cup, hops: false }];
    raid.worn = [4, 5, -1, -1];
    raid.grains = [
      { x: 7, y: 8.4 },
      { x: 13.4, y: 8 }
    ];
    raid.biscuits = [];
    raid.ants = 5;
    raid.x = 11.4;
    raid.y = 10.6;
    raid.turn = -0.25;
    raid.pile = [32, 24, 36].map(value => ({ value, clean: true }));
    raid.trail = Array.from({ length: 60 }, (_, i) => ({
      x: 11.4 - i * 0.13,
      y: 10.6 + i * 0.035 + Math.sin(i / 9) * 0.5
    }));
    const view = new View();
    view.level(1);
    view.size(w, h, 0);
    view.draw(c, raid, c.getTransform().a);
  },
  mount
};
export default kruemel;
