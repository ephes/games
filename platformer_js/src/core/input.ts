import { KEY } from '../sim/types.ts';

const KEYS: Record<string, number> = {
  ArrowLeft: KEY.left,
  KeyA: KEY.left,
  ArrowRight: KEY.right,
  KeyD: KEY.right,
  ArrowUp: KEY.up,
  KeyW: KEY.up,
  ArrowDown: KEY.down,
  KeyS: KEY.down,
  Space: KEY.jump,
  KeyC: KEY.jump,
  KeyZ: KEY.jump,
  KeyK: KEY.jump,
  KeyX: KEY.flame,
  KeyJ: KEY.flame,
  KeyL: KEY.flame,
  ShiftLeft: KEY.flame,
  ShiftRight: KEY.flame,
  Enter: KEY.flame
};

const DIRS = KEY.left | KEY.right | KEY.up | KEY.down;

/** Direction keys for a drag; empty inside the dead zone. */
export function dragKeys(dx: number, dy: number, dead: number): number {
  if (Math.hypot(dx, dy) < dead) return 0;
  const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  return [
    KEY.right,
    KEY.right | KEY.down,
    KEY.down,
    KEY.left | KEY.down,
    KEY.left,
    KEY.left | KEY.up,
    KEY.up,
    KEY.right | KEY.up
  ][(a + 8) % 8]!;
}

/** Keyboard, gamepad and touch in one place, read once per tick. */
export class Input {
  /** Called for Escape, P and the pad's start button. */
  onPause: () => void = () => {};
  onTouch: () => void = () => {};
  enabled = false;
  /** A flame is out, so the next press should act without waiting. */
  flameOut = false;
  /** Keys that are down right now, by code: two may mean the same. */
  private codes = new Set<string>();
  /** Presses shorter than a tick still count once. */
  private tapped = 0;
  private stick = 0;
  private buttons = 0;
  /** Aim of a swipe on the flame button, for one tick. */
  private aim = 0;
  private padPause = false;
  /** Pad actions held since a menu closed do nothing until released. */
  private padMuted = 0;
  /** The same for the keyboard. */
  private keysMuted = 0;
  private root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!e.repeat) this.onPause();
        return;
      }
      const k = KEYS[e.code];
      if (!k) return;
      if (this.enabled) e.preventDefault();
      if (e.repeat) return;
      this.codes.add(e.code);
      if (this.enabled) this.tapped |= k;
    });
    addEventListener('keyup', e => {
      // While Cmd is down, macOS does not report other keys being released.
      if (e.key === 'Meta') this.codes.clear();
      this.codes.delete(e.code);
    });
    addEventListener('blur', () => {
      this.codes.clear();
      this.reset();
    });
    this.touch();
  }

  /** A held direction goes on after a menu, a held button does not. */
  reset(): void {
    this.tapped = this.stick = this.buttons = this.aim = 0;
    this.padMuted = this.keysMuted = KEY.jump | KEY.flame;
    this.padPause = true;
    for (const e of this.root.querySelectorAll('.down'))
      e.classList.remove('down');
  }

  read(): number {
    let k = 0;
    for (const c of this.codes) k |= KEYS[c]!;
    this.keysMuted &= k;
    k &= ~this.keysMuted;
    k |= this.tapped | this.stick | this.buttons;
    this.tapped = 0;
    if (this.aim) {
      k = (k & ~DIRS) | this.aim;
      this.aim = 0;
    }
    k |= this.pad();
    // Opposite directions cancel each other out.
    if ((k & (KEY.left | KEY.right)) === (KEY.left | KEY.right))
      k &= ~(KEY.left | KEY.right);
    return k;
  }

  private pad(): number {
    let k = 0;
    let pause = false;
    for (const p of navigator.getGamepads?.() ?? []) {
      if (!p?.connected) continue;
      const [x = 0, y = 0] = p.axes;
      const on = (i: number): boolean => p.buttons[i]?.pressed ?? false;
      if (x < -0.4 || on(14)) k |= KEY.left;
      if (x > 0.4 || on(15)) k |= KEY.right;
      if (y < -0.5 || on(12)) k |= KEY.up;
      if (y > 0.5 || on(13)) k |= KEY.down;
      if (on(0) || on(3)) k |= KEY.jump;
      if (on(1) || on(2) || on(5) || on(7)) k |= KEY.flame;
      if (on(9)) pause = true;
    }
    this.padMuted &= k;
    k &= ~this.padMuted;
    if (pause && !this.padPause) this.onPause();
    this.padPause = pause;
    return k;
  }

  private touch(): void {
    const zone = this.root.querySelector<HTMLElement>('[data-touch=stick]')!;
    const knob = zone.querySelector<HTMLElement>('i')!;
    const jump = this.root.querySelector<HTMLElement>('[data-touch=jump]')!;
    const flame = this.root.querySelector<HTMLElement>('[data-touch=flame]')!;
    // Safari zooms on a double tap unless the touch itself is cancelled.
    this.root.addEventListener('touchstart', e => e.preventDefault(), {
      passive: false
    });
    addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') this.onTouch();
    });

    const track = (
      el: HTMLElement,
      down: (e: PointerEvent) => void,
      move: (dx: number, dy: number) => void,
      up: (dx: number, dy: number, cancelled: boolean) => void
    ): void => {
      let id = -1;
      let x = 0;
      let y = 0;
      el.addEventListener('pointerdown', e => {
        if (id >= 0) return;
        id = e.pointerId;
        x = e.clientX;
        y = e.clientY;
        el.setPointerCapture(id);
        el.classList.add('down');
        down(e);
      });
      el.addEventListener('pointermove', e => {
        if (e.pointerId === id) move(e.clientX - x, e.clientY - y);
      });
      for (const type of ['pointerup', 'pointercancel'] as const)
        el.addEventListener(type, e => {
          if (e.pointerId !== id) return;
          id = -1;
          el.classList.remove('down');
          up(e.clientX - x, e.clientY - y, type === 'pointercancel');
        });
    };

    track(
      zone,
      e => {
        const r = zone.getBoundingClientRect();
        zone.style.setProperty('--x', `${e.clientX - r.left}px`);
        zone.style.setProperty('--y', `${e.clientY - r.top}px`);
        knob.style.transform = '';
      },
      (dx, dy) => {
        this.stick = dragKeys(dx, dy, 9);
        const n = Math.max(1, Math.hypot(dx, dy) / 34);
        knob.style.transform = `translate(${dx / n}px, ${dy / n}px)`;
      },
      () => {
        this.stick = 0;
        knob.style.transform = '';
      }
    );
    track(
      jump,
      () => {
        this.buttons |= KEY.jump;
        this.tapped |= KEY.jump;
      },
      () => {},
      () => (this.buttons &= ~KEY.jump)
    );
    // Tap: throw the way Docht looks. Swipe: throw that way. If the flame is
    // already out, act at once.
    let waiting = false;
    const fire = (aim: number): void => {
      waiting = false;
      this.tapped |= KEY.flame;
      this.aim = aim;
    };
    track(
      flame,
      () => {
        if (this.flameOut) fire(0);
        else waiting = true;
      },
      (dx, dy) => {
        if (waiting && Math.hypot(dx, dy) > 24) fire(dragKeys(dx, dy, 0));
      },
      (_dx, _dy, cancelled) => {
        if (waiting && !cancelled) fire(0);
        waiting = false;
      }
    );
  }
}
