import { webfilm, startbild } from './camera/film.mjs';
// setze() legt die nächsten Aufgaben fest; der Rest kommt vom Zufall mit festem Startwert.
await webfilm(
  {
    spiel: 'garten',
    stimme: 'erzaehlerin',
    seed: 7,
    musik: 0.55,
    effekte: 0.8,
    sprache: 1.8,
    save: {
      rows: [3, 4, 6, 7, 8, 9],
      games: {
        garten: {
          harvests: 1,
          orders: [
            { who: 0, crop: 'moehre', n: 54, pay: 22 },
            { who: 2, crop: 'radies', n: 24, pay: 9 }
          ]
        }
      }
    }
  },
  async f => {
    const s = f.spiel;
    await s.evaluate(async () => {
      const { Trainer } = await import('/src/core/tasks.ts');
      const alt = Trainer.prototype.next;
      window.__q = [];
      Trainer.prototype.next = function () {
        const t = window.__q.shift();
        return t
          ? {
              a: t[0],
              b: t[1],
              result: t[0] * t[1],
              key: `${Math.min(...t)}x${Math.max(...t)}`
            }
          : alt.call(this);
      };
    });
    const taste = async n => {
      for (const d of String(n)) {
        await f.tippe(s.locator('.numpad .key', { hasText: d }));
        await f.lauf(110);
      }
    };
    const setze = q =>
      f.js(q => {
        window.__q.splice(0, 99, ...q);
      }, q);
    const beet = (i, b) =>
      f.js(
        ([i, b]) =>
          garten.change(g => {
            while (g.beds.length <= i) g.beds.push(null);
            g.beds[i] = b;
          }),
        [i, b]
      );
    const wolke = async richtig => {
      const n = await s.evaluate(r => {
        const e = [...document.querySelectorAll('.cloud')];
        const z = String(garten.thirst().task.result);
        return e.findIndex(x => (x.textContent === z) === r && !x.disabled);
      }, richtig);
      await f.tippe(s.locator('.cloud').nth(n));
    };
    const klick = z => f.js(z => document.querySelector(z).click(), z);
    const ruhe = () => f.js(() => document.activeElement.blur());

    // 1. Gleich der Höhepunkt: Alle ziehen, die Letzte macht den Unterschied.
    await f.js(() => {
      garten.change(g => {
        g.giants = { moehre: 90, erdbeere: 80, tomate: 100 };
      });
    });
    await setze([
      [7, 8],
      [8, 4]
    ]);
    await beet(0, {
      crop: 'radies',
      a: 1,
      b: 1,
      drops: 3,
      giant: true,
      pulls: [63, 48, 54]
    });
    await f.vor(400);
    await klick('.bed');
    await f.vor(300);
    await f.js(() => document.querySelectorAll('.rope')[1].click());
    await f.vor(300);
    await ruhe();
    for (const d of '56') {
      await f.taste(d);
      await f.vor(110);
    }
    await f.vor(250);
    await f.sag(
      'Alle ziehen am Riesenradieschen!',
      'Alle ziehen am **Riesenradieschen!**'
    );
    await f.bis(() => !!document.querySelector('.movesin'), 9000);
    await f.satz();
    await f.lauf(350);
    await f.sag(
      'Es wiegt zweihunderteinundzwanzig Kilo!',
      'Es wiegt **221 Kilo!**'
    );
    await f.satz();
    await startbild(f, () =>
      f.js(() => {
        for (const b of document.querySelectorAll('.panel button'))
          b.style.display = 'none';
      })
    );
    await f.lauf(300);

    // 2. Titel
    const t = await f.titel(
      '<span style="font-size:52px">Naschgarten</span>',
      'Hier wachsen Malaufgaben.'
    );
    await f.text('');
    await f.sag('Naschgarten. Hier wachsen Malaufgaben.', null);
    await f.js(() =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    );
    await f.js(() =>
      garten.change(g => {
        g.giants = {};
        g.coins = 12;
        g.seeds = 0;
        g.beds = [null, null];
      })
    );
    await setze([
      [7, 6],
      [9, 3],
      [4, 8]
    ]);
    await beet(0, { crop: 'moehre', a: 4, b: 7, drops: 0 });
    await f.satz();
    await f.vor(1500);
    await ruhe();
    await f.weg(t);

    // 3. Wolken
    await f.sag(
      'Das Beet hat Durst. Acht mal vier: Welche Wolke passt?',
      'Das Beet hat Durst. **Welche Wolke passt?**'
    );
    await f.lauf(2900);
    await wolke(true);
    await f.satz();
    await f.sag(
      'Und schon schießt alles hoch.',
      'Richtig! Alles **schießt hoch**.'
    );
    await f.satz();
    await f.bis(
      () =>
        document.querySelectorAll('.cloud').length === 3 && !!garten.thirst(),
      4000
    );
    await wolke(false);
    await f.sag(
      'Danebengegriffen? Dann wird Moritz nass, und die richtige winkt.',
      'Daneben? **Moritz wird nass**, die richtige winkt.'
    );
    await f.satz();
    await wolke(true);
    await f.lauf(900);

    // 4. Schnitt zum Säen
    await f.js(() =>
      garten.change(g => {
        g.beds = [null, null];
        g.orders[0] = { who: 0, crop: 'moehre', n: 54, pay: 22 };
      })
    );
    await setze([
      [4, 3],
      [6, 9]
    ]);
    await f.vor(2500);
    await ruhe();

    // 5. Säen: klein oder groß
    await f.sag(
      'Was möchtest du säen? Vier mal drei Möhren? Oder sechs mal neun?',
      'Klein oder **groß**? Du entscheidest.'
    );
    await f.lauf(500);
    await f.tippe('.bed');
    await f.lauf(500);
    await f.tippe(s.locator('.panelwrap .choice').nth(1));
    await ruhe();
    await f.satz();
    await f.tippe(s.locator('.plot').nth(1));
    await f.lauf(900);
    await beet(0, { crop: 'moehre', a: 6, b: 9, drops: 2 });
    await f.vor(500);
    await ruhe();
    await f.sag(
      'Ist es reif, ist das Beet die Aufgabe: sechs Reihen mit je neun.',
      'Das Beet **ist** die Aufgabe.'
    );
    await f.tippe('.bed');
    await f.lauf(2700);
    await taste(54);
    await f.satz();
    await f.sag(
      'Vierundfünfzig Möhren, genau wie bestellt!',
      '**54 Möhren**, genau wie bestellt!'
    );
    await f.lauf(1700);
    await f.tippe('.pay.gets');
    await f.satz();
    await f.lauf(400);

    // 7. Am Seil: leicht oder schwer
    await f.js(() => {
      garten.change(g => {
        g.giants = { radies: 221 };
      });
    });
    await setze([
      [3, 6],
      [9, 8]
    ]);
    await beet(0, { crop: 'erdbeere', a: 1, b: 1, drops: 3, giant: true });
    await f.vor(500);
    await klick('.bed');
    await f.vor(500);
    await ruhe();
    await f.sag(
      'Ein Riese? Jede richtige Aufgabe holt einen Freund ans Seil.',
      'Ein Riese? Jede richtige Aufgabe **holt einen Freund**.'
    );
    await f.lauf(1300);
    await f.tippe(s.locator('.rope').nth(1));
    await f.lauf(600);
    await taste(72);
    await f.satz();
    await f.lauf(900);

    // 8. Später
    await f.js(() =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    );
    await f.js(() =>
      garten.change(g => {
        g.giants = {
          radies: 221,
          moehre: 120,
          erdbeere: 98,
          tomate: 131,
          mais: 104,
          kuerbis: 187
        };
        g.crops = ['radies', 'moehre', 'erdbeere', 'tomate', 'mais', 'kuerbis'];
        g.helpers = ['bienen'];
        g.wishes = ['maus', 'frosch', 'spatz', 'ente', 'eichhorn'];
        g.coins = 496;
        g.seeds = 7;
        g.beds = [
          ['erdbeere', 4, 6, 2],
          ['mais', 3, 5, 1],
          ['tomate', 5, 5, 3],
          ['moehre', 4, 6, 2],
          ['radies', 6, 6, 0],
          ['kuerbis', 3, 4, 4]
        ].map(([crop, a, b, drops]) => ({ crop, a, b, drops }));
        g.orders = [
          { who: 3, crop: 'erdbeere', n: 24, pay: 15 },
          { who: 2, crop: 'mais', n: 22, pay: 25 }
        ];
      })
    );
    await f.vor(6500);
    await ruhe();
    await f.js(() => document.querySelector('.note').classList.remove('show'));
    await f.teil(
      'Später',
      'karte',
      {
        top: '446px',
        left: '146px',
        right: '146px',
        textAlign: 'center',
        fontWeight: 700,
        fontSize: '28px',
        background: '#ffd36b'
      },
      'auf',
      2.6
    );
    await f.sag(
      'Später wohnen viele Tiere hier. Dachs Dörte wünscht sich eine Hängematte.',
      '**Später:** Dörte wünscht sich eine **Hängematte**.'
    );
    await f.lauf(1900);
    await f.tippe('.gardenfoot .quiet');
    await ruhe();
    await f.satz();
    await f.tippe('.wishcard .pay');
    await f.lauf(500);
    await f.sag(
      'Alle Wünsche erfüllt? Dann ist Gartenfest!',
      'Alle Wünsche erfüllt? Dann ist **Gartenfest**!'
    );
    await f.satz();
    await f.lauf(500);
  }
);
