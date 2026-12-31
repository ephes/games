import { webfilm, startbild } from './camera/film.mjs';
const seed = 4;
await webfilm(
  {
    spiel: 'kruemel',
    stimme: 'erzaehler',
    seed,
    breite: 470,
    hoehe: 687.6,
    save: {
      games: {
        kruemel: {
          stars: [0, 2, 3, 2, 0],
          tower: 4,
          colony: 60,
          things: [4, 5, 7, 8, 9, 10, 12, 14]
        }
      }
    }
  },
  async f => {
    const log = s =>
      process.env.LOG &&
      console.log(
        f.t.toFixed(1),
        s.replace(
          /"(fertig|busy|treats|falsch|nap|nest|seit|seitA)":[^,]*,/g,
          ''
        )
      );
    // --- Die Hand: ein echter Finger, der ein Stück vor der Ameise herfährt ---------------
    const cdp = await f.page.context().newCDPSession(f.page);
    // Eine Bewegung, die erst während der Bildaufnahme zugestellt wird, kommt durch die Bilddichte geteilt an. Darum warten, bis sie da ist, und nachsehen, wo.
    const dichte = await f.page.evaluate(() => devicePixelRatio);
    let mal = 1,
      zuletzt = null,
      spaet = 0;
    await f.js(() => {
      for (const t of ['pointerdown', 'pointermove'])
        addEventListener(
          t,
          e => {
            window.__an = { x: e.clientX, y: e.clientY };
          },
          true
        );
    });
    const roh = (type, p) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: p ? [{ x: p.x * mal, y: p.y * mal }] : []
      });
    const send = async (type, p) => {
      if (!p) {
        zuletzt = null;
        return roh(type);
      }
      if (
        type === 'touchMove' &&
        zuletzt &&
        Math.hypot(p.x - zuletzt.x, p.y - zuletzt.y) < 0.6
      )
        return;
      zuletzt = p;
      for (let i = 0; i < 3; i++) {
        await f.js(() => {
          window.__an = null;
        });
        await roh(type, p);
        let an = null;
        for (const bisWann = Date.now() + 250; !an && Date.now() < bisWann;)
          an = await f.js(() => window.__an);
        if (!an) {
          log('Berührung nicht angekommen ' + ++spaet);
          return;
        }
        const r = await f.page.evaluate(() => {
          const e = document.querySelector('iframe'),
            b = e.getBoundingClientRect();
          return { x: b.left, y: b.top, z: b.width / e.offsetWidth };
        });
        const weit = t =>
          Math.hypot(
            (p.x * mal * t - r.x) / r.z - an.x,
            (p.y * mal * t - r.y) / r.z - an.y
          );
        const t = [1, 1 / dichte, dichte].sort((a, b) => weit(a) - weit(b))[0],
          neu = 1 / t;
        if (Math.abs(neu - mal) < 0.01) return;
        log(`Berührung kam mit ${t.toFixed(2)} an, gleiche aus`);
        mal = neu;
        if (type === 'touchStart') await roh('touchEnd');
      }
    };
    let finger = null,
      marke = null;
    const hand = async p => {
      if (p && !finger) {
        finger = p;
        marke = await f.teil(
          '',
          'finger',
          { left: p.x + 'px', top: p.y + 'px' },
          'blende'
        );
        await send('touchStart', p);
      } else if (p) {
        finger = {
          x: finger.x + (p.x - finger.x) * 0.22,
          y: finger.y + (p.y - finger.y) * 0.22
        };
        await send('touchMove', finger);
        await f.page.evaluate(
          ([i, q]) => {
            const e = B.teile[i].e;
            e.style.left = q.x + 'px';
            e.style.top = q.y + 'px';
          },
          [marke, finger]
        );
      } else if (finger) {
        finger = null;
        await send('touchEnd');
        await f.weg(marke);
      }
    };
    await f.js(() => {
      const g = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      window.g = g;
      // Kürzester Weg auf einem Raster, an falschen Keksen und Tellern vorbei; ein Punkt ein Stück voraus.
      window.voraus = (ziel, auch) => {
        const r = kruemel.raid(),
          S = 0.5,
          nx = 40,
          v = kruemel.view,
          k = v.u,
          p = q => ({ x: (q.x - v.left) * k, y: (q.y - v.top) * k });
        if (r.phase !== 'steal') {
          const d = g(ziel, r),
            m = Math.min(1, (r.phase === 'carry' ? 3.6 : 3) / d);
          return p({
            x: r.x + (ziel.x - r.x) * m,
            y: r.y + (ziel.y - r.y) * m
          });
        }
        const zu = (x, y) => {
          const q = { x: x * S, y: y * S };
          if (q.x < 0.6 || q.y < 0.6 || q.x > 19.4 || q.y > 25.4) return true;
          if (g(q, ziel) < 0.6 || g(q, r) < 0.6) return false;
          return (
            r.things.some(t => g(q, t) < t.r + 0.7) ||
            r.biscuits.some(
              b => !b.gone && b !== ziel && g(q, b) < 1.25 && g(b, ziel) > 0.1
            )
          );
        };
        const tx = Math.round(ziel.x / S),
          ty = Math.round(ziel.y / S),
          n = new Map([[ty * nx + tx, -1]]),
          s = [ty * nx + tx];
        for (const a of s) {
          const x = a % nx,
            y = Math.floor(a / nx);
          if (g({ x: x * S, y: y * S }, r) < 0.5) {
            let t = a,
              i = 0;
            for (; i < 5 && n.get(t) >= 0; i++) t = n.get(t);
            return n.get(t) < 0
              ? p(ziel)
              : p({ x: (t % nx) * S, y: Math.floor(t / nx) * S });
          }
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
          ]) {
            const m = (y + dy) * nx + x + dx;
            if (!n.has(m) && !zu(x + dx, y + dy)) {
              n.set(m, a);
              s.push(m);
            }
          }
        }
        return p(ziel);
      };
      window.lage = () => {
        const r = kruemel.raid(),
          c = r.cat,
          d = Math.atan2(r.y - c.y, r.x - c.x) - c.beam,
          becher = [...r.cups].sort((a, b) => g(a, r) - g(b, r))[0];
        return {
          mood: c.mood,
          seit: c.since,
          n: r.pile.length,
          heim: r.brought,
          offen: r.open,
          phase: r.phase,
          treats: r.treats,
          a: r.task.a,
          b: r.task.b,
          e: r.task.result,
          fertig: r.done,
          dry: r.dry,
          seitA: r.time - r.since,
          falsch: r.mistakes,
          nap: r.nap,
          nest: g(r, { x: 10, y: 23.8 }),
          erwischt: r.caught,
          abstand: g(c, r),
          licht: Math.abs(Math.atan2(Math.sin(d), Math.cos(d))),
          hell: r.lit,
          laeuft: r.moving,
          becher: becher ? g(becher, r) : 99,
          gift: r.gift,
          hush: r.hush,
          keks: r.open
            ? g(
                r,
                r.biscuits.find(b => b.value === r.task.result)
              )
            : 99,
          maus: r.mouse?.mood
        };
      };
      window.punkt = was => {
        const r = kruemel.raid();
        const N = { x: 10, y: 23.8 };
        if (was === 'weiter' && !r.open) return voraus(N);
        if (was === 'keks' || was === 'weiter') {
          const b = r.open && r.biscuits.find(b => b.value === r.task.result);
          return b ? voraus(b) : null;
        }
        if (was === 'falsch') {
          const b =
            r.open &&
            r.biscuits
              .filter(b => !b.gone && b.value !== r.task.result)
              .sort((a, b) => g(a, r) - g(b, r))[0];
          return b ? voraus(b) : null;
        }
        if (was === 'becher') {
          const c = [...r.cups].sort((a, b) => g(a, r) - g(b, r))[0];
          return voraus(c);
        }
        if (was === 'maus') return voraus(r.mouse);
        if (was === 'davon') {
          const v = kruemel.view,
            k = v.u;
          return {
            x: (r.x + (r.x > 10 ? -3 : 3) - v.left) * k,
            y: (Math.min(21, r.y + 2.5) - v.top) * k
          };
        }
        if (was === 'kater') return voraus({ x: 17, y: 5.8 });
        if (was === 'hin') {
          if (r.cat.mood !== 'peeks')
            return voraus({ x: 5 + 8 * (Math.floor(r.time / 2.4) % 2), y: 13 });
          const d = g(r, r.cat);
          return voraus({
            x: Math.max(2, Math.min(18, r.x + ((r.x - r.cat.x) / d) * 5)),
            y: Math.min(20, r.y + ((r.y - r.cat.y) / d) * 5)
          });
        }
        return voraus(N);
      };
    });
    const lage = () => f.js(() => lage());
    let ziel = null,
      frech = false;
    // Vor jedem Bild: dorthin zeigen, wo es hingehen soll; loslassen, sobald das Licht nahe ist; im Dunkeln schleichen.
    const mass = 432 / 470;
    const spiele = async () => {
      const l = await lage();
      const still =
        !frech &&
        l.n &&
        ((l.mood === 'stirs' && l.seit > 0.4) ||
          (l.mood === 'peeks' && l.licht < 0.62) ||
          (l.mood === 'peeks' && l.seit < 0.6));
      const p = ziel && !still ? await f.js(w => punkt(w), ziel) : null;
      await hand(p && { x: p.x * mass, y: p.y * mass });
    };
    const wo = () =>
      f.js(() => {
        const r = kruemel.raid(),
          z = q => q.x.toFixed(1) + '/' + q.y.toFixed(1);
        return JSON.stringify({
          ich: z(r),
          aim: r.aim && z(r.aim),
          kekse: r.biscuits.map(
            b =>
              b.value + (b.gone ? 'x' : '') + (b.stale ? 's' : '') + ' ' + z(b)
          ),
          dinge: r.things.map(t => z(t) + ' r' + t.r.toFixed(1)),
          becher: r.cups.map(z),
          aufgabe: r.task
        });
      });
    const bis = async (pruef, max = 20) => {
      for (let i = 0; i < max * 60; i++) {
        const l = await lage();
        if (pruef(l)) {
          log(JSON.stringify(l));
          return l;
        }
        await spiele();
        await f.bild();
      }
      console.error(await wo());
      throw new Error('kam nicht: ' + pruef + JSON.stringify(await lage()));
    };
    const vorBis = async (pruef, max = 60) => {
      let gut = false;
      await f.vor(max * 1000, async () => {
        const l = await lage();
        if (pruef(l)) {
          gut = true;
          return false;
        }
        await spiele();
      });
      if (!gut) console.error(await wo());
      if (!gut)
        throw new Error(
          'kam nicht (vor): ' + pruef + JSON.stringify(await lage())
        );
      log('>> ' + JSON.stringify(await lage()));
    };
    const lauf = ms => f.lauf(ms, spiele),
      satz = () => f.satz(spiele);

    const start = async decke => {
      await f.js(n => {
        const c = document.querySelectorAll('.places .choice');
        if (c.length) c[n].click();
        document.querySelector('.go').click();
      }, decke);
    };
    // Der Startwert des Werkzeugs kommt im Spiel nicht an; ein paar Zufallszahlen vorweg ergeben einen anderen Verlauf.
    await f.js(n => {
      for (let i = 0; i < n; i++) Math.random();
    }, seed - 3);
    // Das Bild aus dem Spiel, groß über die ganze Bühne: Mops, wie er auf Decke n aufwacht.
    const gross = async (decke, sachen, art = 'blende', hoch = 1580) => {
      const url = await f.js(
        async ([d, w, h]) => {
          const { photo } = await import('/src/games/kruemel/photo.ts');
          const p = document.createElement('canvas');
          p.width = 1080;
          p.height = h;
          const c = p.getContext('2d');
          photo(c, 1080, h, d, w);
          return p.toDataURL('image/jpeg', 0.93);
        },
        [decke, sachen, hoch]
      );
      const id = await f.teil(
        `<img src="${url}" style="display:block;width:432px;height:${hoch / 2.5}px">`,
        '',
        { left: '0', top: '0', height: hoch / 2.5 + 'px', overflow: 'hidden' },
        art
      );
      await f.page.evaluate(() =>
        Promise.all([...document.images].map(b => b.decode()))
      );
      if (art === 'fest')
        await f.page.evaluate(i => {
          B.teile[i].von = -9;
          B.zeig(B.t);
        }, id);
      return id;
    };
    let b, c;
    const sag = async (...a) => {
      await satz();
      return f.sag(...a);
    };

    // 0. Der verkleidete Kater, groß, das Bild fährt langsam heran.
    await startbild(f, () => gross(0, [0, 1, 2, 3], 'fest', 1920));
    b = await gross(0, [0, 1, 2, 3], 'fest');
    const start0 = f.t;
    const heran = () =>
      f.page.evaluate(
        ([i, t]) => {
          B.teile[i].e.firstChild.style.transform = `scale(${1 + 0.035 * t})`;
        },
        [b, f.t - start0]
      );
    await f.sag(
      'Huch! Wer hat denn den Kater verkleidet?',
      'Huch! Wer hat denn **den Kater** verkleidet?',
      { nach: 0.15 }
    );
    await f.satz(heran);

    // 1. Der Diebstahl: gleich der erste Griff, dann die nächste Aufgabe mit freiem Keks.
    await start(0);
    ziel = null;
    await f.vor(3700);
    ziel = 'keks';
    await vorBis(l => l.keks < 5.6);
    await f.weg(b);
    await f.sag(
      'Psst! Das waren die Ameisen. Sie klauen Kekse.',
      'Das waren die Ameisen. Sie **klauen Kekse**.'
    );
    await bis(l => l.n === 1);
    await lauf(200);
    ziel = 'nest';
    await bis(l => l.heim === 1);
    await hand(null);
    ziel = null;
    await satz();
    await bis(l => l.offen && l.seitA > 0.5);
    let l = await lage();
    await f.sag(
      `${wort(l.a)} mal ${klein(l.b)}? Dann die ${wort(l.e)}!`,
      `${l.a} · ${l.b}? Dann **die ${l.e}**!`
    );
    await lauf(500);
    // Der Kater: das Licht kommt auf dem Heimweg.
    ziel = 'keks';
    await bis(l => l.n === 1);
    ziel = 'nest';
    await satz();
    await bis(l => l.mood === 'stirs' || l.mood === 'peeks');
    await f.sag(
      'Oh! Der Kater leuchtet alles ab.',
      'Oh! Der Kater **leuchtet alles ab**.'
    );
    await satz();
    await f.sag(
      'Im Licht: stehen bleiben! Im Dunkeln: weiter schleichen!',
      'Im Licht: **stehen**. Im Dunkeln: **schleichen**.'
    );
    await satz();
    await bis(l => l.heim >= 2 || l.nest < 3.4, 8);
    await hand(null);

    // 2. Titel.
    const t = await f.titel(
      '<span style="font-size:53px">Krümelklau</span>',
      'Viele kleine Diebe und ein Kater.'
    );
    await f.sag('Krümelklau!', null);
    await f.text('');
    await f.satz();
    ziel = 'nest';
    await vorBis(l => l.heim >= 2 && l.mood === 'sleeps');
    ziel = null;
    await vorBis(l => l.offen && l.seitA > 0.4);
    await f.vor(1500);
    await f.weg(t);
    ziel = 'keks';

    // 3. Der Keks ist die Beute, und drei auf einmal.
    await f.sag(
      'Der Keks mit der richtigen Zahl ist die Beute.',
      'Der Keks mit der **richtigen Zahl** ist die Beute.'
    );
    await bis(l => l.n >= 1);
    await satz();
    await vorBis(
      l => l.n === 2 && l.offen && l.mood === 'sleeps' && l.keks < 5
    );
    await f.sag('Drei auf einmal?', 'Drei auf einmal?');
    await bis(l => {
      if (l.n >= 3) ziel = 'nest';
      return l.n >= 3;
    });
    await satz();
    await f.sag(
      'Das macht dich langsam.',
      'Drei auf einmal? Das macht **langsam**.'
    );
    await lauf(1500);
    await satz();
    await vorBis(l => {
      if (l.n === 0) throw new Error('kam nicht: Heimweg');
      return l.mood === 'sleeps' && l.laeuft && l.nest < 5;
    });
    await bis(l => l.heim >= 5);
    await hand(null);
    ziel = null;
    await f.sag(
      'Dafür ziehen die Ameisen dem Kater etwas an!',
      'Dafür ziehen sie **dem Kater** etwas an!'
    );
    await f.zoom(290, 215, 1.25, 900);
    await satz();
    await lauf(200);
    await f.zoom(0, 0, 1, 10);
    await f.lauf(60);

    // 4. Im Licht gelaufen: Jagd, Becher, und der Becher läuft davon.
    await f.text('');
    ziel = 'keks';
    await vorBis(l => l.n === 1);
    ziel = 'hin';
    await vorBis(
      l =>
        l.mood === 'peeks' &&
        l.seit > 0.35 &&
        !l.hell &&
        l.licht < 1 &&
        l.becher > 2.6 &&
        l.becher < 6,
      150
    );
    frech = true;
    await bis(l => l.hell && l.laeuft);
    await f.sag('Du läufst im Licht?', 'Du läufst **im Licht?**');
    await bis(l => l.mood === 'hunts');
    ziel = 'becher';
    await sag('Schnell, unter den Becher!', 'Schnell, **unter den Becher!**');
    await bis(l => {
      if (l.mood === 'eats') throw new Error('kam nicht: gerettet');
      return l.mood === 'sniffs' || l.mood === 'returns';
    });
    await bis(l => l.mood !== 'sniffs' || l.seit > 0.05);
    ziel = null;
    await lauf(250);
    ziel = 'davon';
    await satz();
    await f.sag(
      'Nur ein Becher? Und schon läuft er davon.',
      'Nur ein Becher? Und schon **läuft er davon**.'
    );
    await bis(l => l.mood === 'returns');
    await satz();
    frech = false;
    await hand(null);

    // 5. Das Finale, kurz: hochheben, einmal blinzeln, aufwachen.
    ziel = 'weiter';
    await vorBis(l => {
      ziel = l.n + l.heim >= 8 ? 'nest' : 'weiter';
      return l.phase === 'big';
    }, 120);
    ziel = 'kater';
    await vorBis(l => l.phase === 'lift');
    await hand(null);
    ziel = null;
    await f.sag(
      'Zum Schluss tragen sie ihn weg. Samt Kissen!',
      'Zum Schluss tragen sie ihn weg. **Samt Kissen!**'
    );
    await bis(l => l.phase === 'carry' && l.offen && l.seitA > 0.7);
    ziel = 'falsch';
    await bis(l => l.hush > 0);
    await satz();
    await f.sag(
      'Falscher Keks? Dann blinzelt er!',
      'Falscher Keks? Dann **blinzelt er!**'
    );
    await satz();
    await hand(null);
    ziel = 'weiter';
    await vorBis(l => l.phase === 'parade');
    await hand(null);
    ziel = null;
    b = await gross(0, await f.js(() => [...kruemel.raid().worn]));
    await f.sag(
      'Und wo wacht er auf? Im Blumenbeet!',
      'Und wo wacht er auf? **Im Blumenbeet!**'
    );
    await satz();
    await f.lauf(250);
    await vorBis(l => l.fertig);
    await f.vor(300);

    // 6. Spätere Decken haben ihren eigenen Kniff.
    await f.js(() =>
      [...document.querySelectorAll('.panel button')].at(-1).click()
    );
    await f.vor(100);
    await start(3);
    ziel = 'keks';
    await vorBis(l => l.n === 1);
    ziel = 'maus';
    await vorBis(l => l.maus === 'runs');
    ziel = 'nest';
    await vorBis(l => l.offen);
    await f.weg(b);
    await f.sag(
      'Auf späteren Decken jagt er eine Aufziehmaus.',
      'Auf späteren Decken jagt er **eine Aufziehmaus**.'
    );
    await satz();
    await hand(null);

    // 7. Schluss: der verkleidete Kater, groß.
    b = await gross(1, [4, 5, 6, 7]);
    await f.sag(
      'Fünf Decken, fünf Verkleidungen.',
      'Fünf Decken, **fünf Verkleidungen**.'
    );
    await f.lauf(1150);
    c = await gross(4, [16, 17, 18, 19]);
    await f.satz();
    await f.lauf(150);
    await gross(3, [12, 13, 14, 15]);
    await f.sag('Wer klaut mit?', '**Wer klaut mit?**');
    await f.satz();
    await f.lauf(600);
  }
);
function klein(n) {
  const e = [
    'null',
    'eins',
    'zwei',
    'drei',
    'vier',
    'fünf',
    'sechs',
    'sieben',
    'acht',
    'neun',
    'zehn',
    'elf',
    'zwölf'
  ];
  if (n <= 12) return e[n];
  const z = [
      '',
      'zehn',
      'zwanzig',
      'dreißig',
      'vierzig',
      'fünfzig',
      'sechzig',
      'siebzig',
      'achtzig',
      'neunzig'
    ],
    u = n % 10,
    d = (n - u) / 10;
  const s = { 1: 'ein', 6: 'sech', 7: 'sieb' };
  if (d === 1) return (u === 6 || u === 7 ? s[u] : e[u]) + 'zehn';
  return (u ? (u === 1 ? 'ein' : e[u]) + 'und' : '') + z[d];
}
function wort(n) {
  const k = klein(n);
  return k[0].toUpperCase() + k.slice(1);
}
