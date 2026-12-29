// Läuft in jedem Rahmen vor allen Skripten: gestellte Uhr, fester Zufall, Ton in gestellter Zeit.
(() => {
  const K = (window.__k = {
    t: 1000,
    dt: 1000 / 60,
    raf: [],
    timer: new Map(),
    nr: 0,
    audio: null,
    tonStart: null,
    lieder: [],
    film: 0
  });
  // Zufall mit festem Startwert, damit jede Aufnahme gleich abläuft.
  let r = window.name.startsWith('spiel:') ? +window.name.slice(6) : 1;
  Math.random = () => {
    r = (r + 0x6d2b79f5) | 0;
    let x = Math.imul(r ^ (r >>> 15), 1 | r);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  if (window === top) return;
  const d0 = Date.UTC(2026, 11, 29, 9);
  performance.now = () => K.t;
  Date.now = () => Math.round(d0 + K.t);
  window.requestAnimationFrame = f => {
    K.raf.push([++K.nr, f]);
    return K.nr;
  };
  window.cancelAnimationFrame = id => {
    K.raf = K.raf.filter(x => x[0] !== id);
  };
  const timer =
    wieder =>
    (f, ms = 0, ...a) => {
      K.timer.set(++K.nr, {
        f,
        a,
        um: K.t + Math.max(1, +ms || 0),
        alle: wieder ? Math.max(4, +ms || 4) : 0
      });
      return K.nr;
    };
  window.setTimeout = timer(false);
  window.setInterval = timer(true);
  window.clearTimeout = window.clearInterval = id => {
    K.timer.delete(id);
  };
  // Der Tonkontext rechnet nur so weit, wie der Film schon ist.
  const O = window.OfflineAudioContext,
    LANG = 400;
  window.AudioContext = function () {
    const c = new O(2, 48000 * LANG, 48000);
    let an = true;
    Object.defineProperty(c, 'state', {
      get: () => (an ? 'running' : 'suspended')
    });
    K.audio = {
      c,
      weiter: O.prototype.resume.bind(c),
      halt: O.prototype.suspend.bind(c),
      los: false,
      bis: 0
    };
    c.resume = async () => {
      an = true;
    };
    c.suspend = async () => {
      an = false;
    };
    K.tonStart = K.audioT;
    return c;
  };
  K.audioT = 0;
  K.ton = async dt => {
    K.audioT += dt / 1000;
    const a = K.audio;
    if (!a) return;
    a.bis += dt / 1000;
    const h = a.halt(a.bis);
    if (!a.los) {
      a.los = true;
      a.fertig = a.c.startRendering();
    } else a.weiter();
    await h;
  };
  const gesehen = new WeakMap();
  K.animieren = dt => {
    for (const a of document.getAnimations({ subtree: true }))
      try {
        if (!gesehen.has(a)) {
          gesehen.set(a, 0);
          a.pause();
          a.currentTime = 0;
          continue;
        }
        const t = gesehen.get(a) + dt;
        gesehen.set(a, t);
        if (t >= a.effect.getComputedTiming().endTime) a.finish();
        else a.currentTime = t;
      } catch {}
  };
  // Ein Bild weiter. tempo < 1 = Zeitlupe (Ton läuft normal weiter).
  K.schritt = async (tempo = 1) => {
    const ziel = K.t + K.dt * tempo + 1e-4;
    for (let i = 0; i < 1000; i++) {
      let n = null;
      for (const e of K.timer)
        if (e[1].um <= ziel && (!n || e[1].um < n[1].um)) n = e;
      if (!n) break;
      K.t = Math.max(K.t, n[1].um);
      if (n[1].alle) n[1].um += n[1].alle;
      else K.timer.delete(n[0]);
      n[1].f(...n[1].a);
      await null;
    }
    K.t = ziel;
    const q = K.raf;
    K.raf = [];
    for (const [, f] of q) f(K.t);
    K.animieren(K.dt * tempo);
    await K.ton(K.dt);
  };
  K.wav = async () => {
    if (!K.audio) return null;
    const { c, bis } = K.audio,
      n = Math.round(bis * 48000);
    K.audio.weiter();
    const b = await K.audio.fertig;
    const L = b.getChannelData(0),
      R = b.getChannelData(1),
      o = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) {
      o[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767;
      o[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767;
    }
    const u = new Uint8Array(o.buffer);
    let s = '';
    for (let i = 0; i < u.length; i += 32768)
      s += String.fromCharCode(...u.subarray(i, i + 32768));
    return btoa(s);
  };
})();
