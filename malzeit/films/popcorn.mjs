import { webfilm, startbild } from './camera/film.mjs';

const EIN = [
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
  'zwölf',
  'dreizehn',
  'vierzehn',
  'fünfzehn',
  'sechzehn',
  'siebzehn',
  'achtzehn',
  'neunzehn'
];
const ZEHN = [
  '',
  '',
  'zwanzig',
  'dreißig',
  'vierzig',
  'fünfzig',
  'sechzig',
  'siebzig',
  'achtzig',
  'neunzig'
];
const wort = n =>
  n < 20
    ? EIN[n]
    : n === 100
      ? 'hundert'
      : (n % 10 ? (n % 10 === 1 ? 'ein' : EIN[n % 10]) + 'und' : '') +
        ZEHN[Math.floor(n / 10)];
const gross = s => s[0].toUpperCase() + s.slice(1);

// Das Kind im Film kann die leichten Aufgaben schon und übt die schweren.
const facts = {};
for (const r of [6, 7, 8])
  for (let n = 1; n <= 10; n++) {
    const leicht = n < 4 || n === 5 || n === 10;
    facts[`${Math.min(r, n)}x${Math.max(r, n)}`] = {
      box: leicht ? 5 : 1,
      right: leicht ? 9 : 1,
      wrong: leicht ? 0 : 1
    };
  }

await webfilm(
  {
    spiel: 'popcorn',
    stimme: 'erzaehlerin',
    seed: 3,
    save: { rows: [6, 7, 8], facts, games: { popcorn: {} } },
    musik: 0.7
  },
  async f => {
    const lage = () =>
      f.js(() => {
        const c = window.popcorn.climb();
        return {
          floor: c.floor,
          a: c.task.a,
          b: c.task.b,
          r: c.task.result,
          vy: c.vy,
          crew: c.crew.length,
          flying: c.flying,
          done: c.done,
          air: c.air,
          floats: c.floats,
          chain: c.chain,
          picked: !!c.picked,
          jar: c.jar
        };
      });

    // Sätze warten, bis der vorige zu Ende ist; das Spiel läuft dabei weiter.
    const saetze = [];
    const sag = (gesprochen, text, o) => saetze.push([gesprochen, text, o]);
    const jetzt = async () => {
      if (saetze.length && f.t * 60 >= f.ende) {
        const [g, t, o] = saetze.shift();
        await f.sag(g, t, o);
      }
    };
    const still = () => !saetze.length && f.t * 60 >= f.ende;

    // Ein echter Finger: tippt auf Teller, zieht im Karamellflug.
    const teller = async (welcher = null) => {
      const p = await f.js(ok => {
        const { climb, view } = window.popcorn,
          c = climb();
        const q = c.plates.filter(
          p => !p.broken && p.y > c.base && p.value === (ok ?? c.task.result)
        )[0];
        return (
          q && {
            x: innerWidth / 2 + (q.x - 5) * view.u,
            y: innerHeight - (q.y - 2 - view.low) * view.u
          }
        );
      }, welcher);
      if (p && p.y > 260 && p.y < 625) {
        await f.tippe([p.x, p.y]);
        return true;
      }
      return false;
    };
    const ziel = () =>
      f.js(() => {
        const { climb, view } = window.popcorn,
          c = climb();
        const s = c.candy.filter(
          s => !s.gone && s.y > c.y + 0.2 && s.y < c.y + 3.2
        );
        const x = s.length ? s.reduce((n, s) => n + s.x, 0) / s.length : 5;
        return innerWidth / 2 + (x - 5) * view.u;
      });
    let zug = null;
    // Berührungen kommen beim Filmen verspätet an, darum bekommt das Spiel die Stelle des Fingers direkt.
    const ziehen = async () => {
      const x = await ziel(),
        y = 588;
      if (!zug)
        zug = {
          x: 216,
          id: await f.teil(
            '',
            'finger',
            { left: '216px', top: y + 'px' },
            'blende'
          )
        };
      zug.x += (x - zug.x) * 0.22;
      await f.js(x => {
        const { climb, view } = window.popcorn;
        climb().aim = view.column(x);
      }, zug.x);
      await f.page.evaluate(
        ([i, x]) => {
          B.teile[i].e.style.left = x + 'px';
        },
        [zug.id, zug.x]
      );
    };
    const loslassen = async () => {
      if (zug) {
        await f.page.evaluate(i => B.teile[i].e.remove(), zug.id);
        zug = null;
      }
    };

    /** Spielen und filmen, bis fertig() gilt. denk: Sekunden bis zum Tippen je Etage; null heißt warten. */
    let frage = -1,
      seit = 0;
    const spiele = async (fertig, denk = () => 0.9) => {
      for (let n = 0; n < 60 * 40; n++) {
        const l = await lage();
        if (await fertig(l)) return;
        await jetzt();
        if (l.floor !== frage) {
          frage = l.floor;
          seit = 0;
        }
        if (l.flying) {
          await ziehen();
          seit = 0;
        } else {
          await loslassen();
          seit += 1 / 60;
          const d = denk(l.floor);
          if (l.floor < 24 && !l.picked && d !== null && seit >= d) {
            if (await teller()) {
              seit = -5;
              continue;
            }
          }
        }
        await f.bild();
      }
      throw new Error('hängt');
    };
    /** Ungefilmt weiterspielen (Schnitt); auf Etage daneben erst falsch. */
    const weiter = async (bis, daneben = -1) => {
      let vertan = false,
        warte = 0;
      await f.vor(120000, async () => {
        const l = await lage();
        if (l.floor >= bis && !l.flying) return false;
        if (l.flying) {
          await f.js(() => {
            const c = window.popcorn.climb();
            const s = c.candy.find(s => !s.gone && s.y > c.y);
            c.aim = s ? s.x : 5;
          });
          warte = 0;
          return;
        }
        if (l.picked || ++warte < 55) return;
        const f1 = l.floor === daneben && !vertan;
        warte = 0;
        if (f1) vertan = true;
        await f.js(ok => {
          const c = window.popcorn.climb();
          const p = c.plates.find(
            p => !p.broken && p.y > c.base && (p.value === c.task.result) === ok
          );
          if (p) c.pick(Math.round((p.x - 1.75) / 3.25));
        }, !f1);
      });
      frage = -1;
    };

    const marke = (text, top = 150) =>
      f.teil(text, 'pfeil', { left: '24px', top: top + 'px' }, 'auf', 2.2);
    const NAMEN = await f.js(
      async () => (await import('/src/games/popcorn/friends.ts')).NAMES
    );

    // 0  Zuerst der ganze Schwarm auf dem Weg zum Mond; dahinter ein neuer, leerer Spielstand.
    const leer = await f.js(() => localStorage.getItem('malzeit'));
    await f.js(() => document.querySelector('.go').click());
    await f.vor(700);
    await weiter(23);
    await f.vor(1300);
    await teller();
    await f.vor(9000, async () => !(await lage()).flying);
    await f.vor(150, ziehen);
    await startbild(f, () => f.vor(1100, ziehen));
    sag(
      'Popp, popp, popp! So viele Freunde fliegen zum Mond!',
      '**Popp, popp, popp!** So viele Freunde fliegen zum Mond!',
      { nach: 0.1 }
    );
    await spiele(
      l => still() || !l.flying,
      () => null
    );
    await f.lauf(200, ziehen);
    await loslassen();
    const t = await f.titel('Popcorn', 'Rechne dich hoch!');
    await f.text('');
    await f.lauf(400);
    await f.js(() => {
      location.hash = '';
    });
    await f.vor(200);
    await f.js(s => {
      localStorage.setItem('malzeit', s);
      dispatchEvent(new Event('storage'));
      location.hash = '#popcorn';
    }, leer);
    await f.vor(300);
    await f.satz();
    sag('Popcorn. Rechne dich hoch!', null);
    await f.lauf(20);
    await jetzt();

    // 1  Eine Rechnung, ein Popp: der Anfang eines neuen Kindes
    await f.js(() => document.querySelector('.go').click());
    await f.vor(700);
    let l = await lage();
    await f.satz();
    await f.weg(t);
    frage = -1;
    await f.lauf(250);
    sag(
      `${gross(wort(l.a))} mal ${wort(l.b)}? Tipp auf die ${wort(l.r)}!`,
      `${l.a} · ${l.b}? Tipp auf **die ${l.r}!**`,
      { nach: 0 }
    );
    await jetzt();
    await f.lauf(1900);
    await teller();
    await f.bis(() => window.popcorn.climb().floor === 1, 3000);
    f.tempo = 0.5;
    await f.lauf(500);
    f.tempo = 1;
    sag(
      'Popp! Der erste Freund fliegt mit.',
      '**Popp!** Der erste Freund fliegt mit.'
    );
    // 2  Ohne Landung
    sag(
      'Wer im Schweben weiterrechnet, landet gar nicht erst.',
      'Wer **im Schweben** weiterrechnet, landet gar nicht erst.',
      { nach: 0.1 }
    );
    await spiele(
      l => l.floor === 4 && l.floats && still(),
      e => (e === 4 ? null : e === 1 ? 1.7 : 1.3)
    );
    // 3  Nachdenken
    sag('Zu schwer?', '**Zu schwer?**', { nach: 0.5 });
    await spiele(still, () => null);
    await f.vor(
      12000,
      async () =>
        await f.js(() => {
          const c = window.popcorn.climb();
          return c.seen < c.teacher.thinkTime(c.task) - 0.15;
        })
    );
    await marke('8 Sekunden später', 584);
    sag(
      'Dann landest du und denkst in Ruhe nach.',
      'Dann landest du und **denkst in Ruhe nach**.',
      { nach: 0.7 }
    );
    await spiele(
      l => !l.air && still(),
      () => null
    );
    // 4  Karamellflug
    await teller();
    await spiele(
      l => l.flying,
      () => null
    );
    sag(
      'Zwischendurch lenkst du mit dem Finger.',
      'Zwischendurch lenkst du **mit dem Finger**.',
      { nach: 0.2 }
    );
    sag(
      'Karamell macht deine Freunde golden!',
      'Karamell macht deine Freunde **golden!**'
    );
    await spiele(
      l => !l.flying && still(),
      () => null
    );
    await loslassen();
    // 5  Ein Fehler
    let patzer = -1,
      daneben;
    for (let e = 11; patzer < 0; e++) {
      if (e === 24) throw new Error('keine passende Aufgabe');
      await weiter(e);
      const g = await f.js(() => {
        const c = window.popcorn.climb(),
          { a, b, result: r } = c.task;
        const w = c.plates
          .map(p => p.value)
          .find(v => [a, b].includes(Math.abs(v - r)));
        return { gut: w && a > 5 && b > 5 && a < 10 && b < 10, a, b, w };
      });
      if (g.gut && e % 5 < 4) {
        patzer = e;
        daneben = g.w;
        console.log('Patzer auf Etage', e, g);
      }
    }
    const wer = NAMEN[patzer];
    await f.vor(1500);
    await marke(`Später: Etage ${patzer}`, 584);
    sag('Und wenn du danebenliegst?', 'Und wenn du **danebenliegst**?', {
      nach: 0
    });
    await spiele(still, () => null);
    await teller(daneben);
    await f.bis(() => window.popcorn.climb().missed, 3000);
    sag(
      'Dann steht sofort die Lösung da.',
      'Dann steht sofort die **Lösung** da.',
      { nach: 0.1 }
    );
    await spiele(still, () => null);
    sag(`${wer} bleibt zurück.`, `**${wer}** bleibt zurück.`, { nach: 0.2 });
    await spiele(
      l => l.floor > patzer && l.floats && still(),
      e => (e === patzer ? 0.1 : null)
    );
    // 6  Karamell holt den Freund zurück
    const naechster = Math.ceil((patzer + 1) / 5) * 5;
    await weiter(naechster - 1);
    await f.vor(1300);
    await spiele(
      l => l.flying,
      () => 0.1
    );
    sag(
      `Aber mit Karamell holst du ${wer} zurück!`,
      `Aber mit **Karamell** holst du ${wer} zurück!`,
      { nach: 0.3 }
    );
    await spiele(
      l => l.floor >= naechster && !l.flying && still(),
      () => null
    );
    await loslassen();
    // 7  Der Schwarm und der Mond
    await weiter(23);
    await f.vor(1300);
    await marke('Später: kurz vor dem Mond', 205);
    sag('Und jetzt alle vierundzwanzig!', 'Und jetzt **alle 24!**', {
      nach: 0.1
    });
    await spiele(
      l => l.flying,
      () => 0.7
    );
    sag(
      'Je mehr Freunde, desto breiter der Schwarm.',
      'Je mehr Freunde, desto **breiter der Schwarm**.'
    );
    await spiele(l => l.done && still());
    await loslassen();
    sag('Auf dem Mond wird gefeiert.', 'Auf dem Mond wird **gefeiert**.', {
      nach: 0.3
    });
    await spiele(still);
    await f.bis(() => document.querySelector('.panel'), 5000);
    console.log(
      (await f.js(() => document.querySelector('.panel').innerText))
        .split('\n')
        .slice(0, 10)
        .join(' | ')
    );
    sag(
      'Alle da! Und wer wird als Nächstes golden?',
      'Alle da! Und wer wird **als Nächstes golden**?',
      { nach: 0.2 }
    );
    await jetzt();
    await f.lauf(2300);
    await f.tippe('.go');
    await spiele(still, () => null);
    await f.lauf(600);
  }
);
