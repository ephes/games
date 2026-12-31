import fs from 'node:fs';
import { webfilm, startbild } from './camera/film.mjs';
const W = [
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
  ],
  Z = [
    ,
    ,
    'zwanzig',
    'dreißig',
    'vierzig',
    'fünfzig',
    'sechzig',
    'siebzig',
    'achtzig',
    'neunzig'
  ];
const zahl = n =>
    n < 20
      ? W[n]
      : (n % 10 ? (n % 10 === 1 ? 'ein' : W[n % 10]) + 'und' : '') +
        Z[(n / 10) | 0],
  gross = s => s[0].toUpperCase() + s.slice(1);
await webfilm(
  { spiel: 'kloss', stimme: 'erzaehler', seed: 11, save: { rows: [6, 7, 8] } },
  async f => {
    await f.spiel.evaluate(
      fs.readFileSync(new URL('./kloss-player.js', import.meta.url), 'utf8')
    );
    const body = f.spiel.locator('body');
    let o = { denk: 99 };
    const da = (fn, a) => f.js(fn, a),
      bot = async () => {
        const k = await f.js(o => botZug(o), o);
        if (k) await body.press(k);
      };
    const info = () =>
      da(() => {
        const { task, answers } = kloss.run().gate,
          { a, b, result } = task;
        return {
          a,
          b,
          result,
          n: answers.indexOf(result),
          p: kloss.view.plates.map(p => ({ x: p.x, y: p.y }))
        };
      });
    const marke = async t =>
      console.log(
        f.t.toFixed(1),
        t,
        await da(() => {
          const r = kloss.run();
          return `Tisch ${r.stage} Größe ${r.size} Herzen ${r.hearts} ${r.time.toFixed(1)}`;
        })
      );
    const los = async () => {
      await f.spiel.locator('.go').first().click();
    };
    // Schnitt zu einem anderen Tisch und dort zu einem Stück davon.
    const tisch = (n, stueck, groesse = 0) =>
      da(
        ([n, s, g]) => {
          const r = kloss.run();
          r.stage = n - 1;
          r.gate = null;
          r.hearts = 5;
          r.nextTable();
          r.events = [];
          document.querySelector('.question').className = 'question';
          document.querySelector('.note').classList.remove('show');
          r.size = g;
          r.shield = false;
          r.peas = 60 + 150 * n;
          r.x = 0;
          r.lane = 0;
          r.items = [];
          r.lake = null;
          if (s) r.taskAt = r.stretch(r.dist + r.pace * 3, 0, s);
          else {
            r.taskAt = 1e9;
          }
        },
        [n, stueck, groesse]
      );
    const aufgabe = g =>
      da(g => {
        const r = kloss.run();
        r.size = g;
        r.hearts = 5;
        for (let n = 0; n < 60; n++) {
          r.gate = null;
          r.items = [];
          r.events = [];
          r.ask();
          const { a, b } = r.gate.task;
          if (
            a > 5 &&
            b > 5 &&
            a < 10 &&
            !(window.war ??= []).includes(a * b)
          ) {
            window.war.push(a * b);
            break;
          }
        }
      }, g);
    // Bis die Teller noch so viele Sekunden weit weg sind.
    const nah = async (s, bild) => {
      while (
        await da(
          s => (kloss.run().gate.z - kloss.run().dist) / kloss.run().pace > s,
          s
        )
      )
        await f[bild ? 'lauf' : 'vor'](50, bot);
    };
    const tipp = async n => {
      const i = await info();
      await f.tippe([i.p[n ?? i.n].x, i.p[n ?? i.n].y]);
    };

    // Hüpft wie ein Kind nach den Erbsen in Sprunghöhe.
    const huepf = async () => {
      if (
        await da(() => {
          const r = kloss.run();
          if (r.y > 0 || r.vy > 0) return false;
          const h = r.items.filter(
            i =>
              i.kind === 'pea' &&
              i.y > 1 &&
              !i.gone &&
              i.lane === r.lane &&
              i.z > r.dist &&
              i.z < (r.gate?.z ?? 1e9)
          );
          const m = h[1];
          return !!m && (m.z - r.dist) / r.speed < (r.peak * 2) / 9.2;
        })
      )
        await body.press('ArrowUp');
    };
    // Der Moment des Wachsens in Zeitlupe.
    const wachse = async ms => {
      f.tempo = 0.35;
      await f.lauf(ms);
      f.tempo = 1;
    };

    // 1. Sofort der Riese: Der dritte Teller ist schon getroffen, wenn der Film beginnt.
    await f.vor(200);
    await los();
    await f.vor(600);
    await da(() => {
      kloss.run().peas = 34;
    });
    await aufgabe(2);
    await f.vor(1200, bot);
    await nah(2.2);
    await tipp();
    let i;
    await f.vor(
      9000,
      async () =>
        !(await da(
          () =>
            kloss.run().giant ||
            (kloss.run().gate?.z ?? 0) - kloss.run().dist < 5
        ))
    );
    await marke('gleich riesig');
    o = { denk: 0.2 };
    await f.sag(
      'Platz da! Hier rollt ein Riesenkloß!',
      'Platz da! Hier rollt ein **Riesenkloß!**'
    );
    await f.bis(() => kloss.run().giant, 6000);
    await marke('riesig');
    await wachse(1000);
    await f.satz(bot);
    await f.lauf(900, bot);
    await startbild(f);
    await f.lauf(700, bot);
    const t = await f.titel('Rolle, Kloß!', 'Wer richtig rechnet, wächst.');
    await f.sag('Rolle, Kloß!', null, { nach: 0 });
    await f.text('');
    await da(() => document.querySelector('.hud .round').click());
    await f.vor(50);
    await f.spiel.locator('.panel .quiet').click();
    await f.vor(50);
    await los();
    await f.vor(200);
    const hinweis = an =>
      da(an => {
        document.querySelector('.note').style.visibility = an ? '' : 'hidden';
      }, an);
    await aufgabe(0);
    await hinweis(false);
    await f.lauf(700);
    await nah(4.9);
    await f.weg(t);

    // 2. Klein anfangen, der Weg lädt zum Hüpfen ein, wachsen.
    await marke('klein');
    o = { denk: 99 };
    i = await info();
    await f.sag(
      `Am Anfang ist er klein. ${gross(zahl(i.a))} mal ${zahl(i.b)}? Tipp auf den richtigen Teller!`,
      `Am Anfang ist er klein. ${i.a}&nbsp;·&nbsp;${i.b}? **Tipp auf den Teller!**`
    );
    await f.lauf(2700, huepf);
    await tipp();
    await f.bis(() => (kloss.run().gate?.z ?? 0) - kloss.run().dist < 14, 6000);
    const wo = () =>
      da(() => {
        const v = kloss.view,
          r = kloss.run(),
          [x, y, s] = v.at(r.x, v.back, r.x * 0.55);
        return { x, y: y - v.r * s };
      });
    let k = await wo();
    await f.zoom(k.x, k.y + 10, 1.7, 350);
    await f.bis(() => kloss.run().size === 1, 6000);
    await marke('wächst');
    await da(() => {
      const r = kloss.run();
      r.items = r.items.filter(i => i.z > r.dist + r.pace * 2.6);
    });
    await f.sag(
      'Jede richtige Antwort macht ihn größer.',
      'Jede richtige Antwort macht ihn **größer**.'
    );
    await wachse(1100);
    await f.zoom(k.x, k.y, 1, 450);
    await f.lauf(300, bot);
    await hinweis(true);
    await f.satz(bot);

    // 3. Verrechnet.
    await aufgabe(1);
    await f.vor(900);
    await nah(2.6);
    i = await info();
    await marke(`falsch: ${i.a} mal ${i.b}`);
    await f.sag(
      'Und wenn man sich verrechnet?',
      'Und wenn man sich **verrechnet**?'
    );
    await f.lauf(300);
    await tipp((i.n + 1) % 3);
    await f.bis(() => kloss.run().lesson > 0, 9000);
    await f.sag(
      'Dann steht da die Lösung. Und bei Gemütlich liegt dort ein neues Herz.',
      'Dann steht da **die Lösung**.<br>In „Gemütlich“: **ein neues Herz**.'
    );
    // Wie ein Kind, das gelesen hat: weiter.
    await f.lauf(1500);
    await body.press('ArrowUp');
    await f.bis(() => kloss.run().hearts === 5, 9000, bot);
    await marke('Herz');
    await f.satz(bot);
    await f.lauf(250, bot);

    // 4. Jeder Tisch ist anders.
    const start = 'Und jeder Tisch hat seinen eigenen Dreh. ';
    await tisch(1, 'rush');
    await f.vor(1500, bot);
    await f.sag(
      start + 'Im Garten kullern einem Äpfel entgegen.',
      'Jeder Tisch ist anders: im Garten **rollende Äpfel**.'
    );
    await f.satz(bot);
    await marke('Kakao');
    await tisch(2, 'lake');
    await f.vor(2300, bot);
    await f.sag(
      'Hier geht es auf Keksen über den Kakao.',
      'Auf **Keksen über den Kakao**.'
    );
    await f.satz(bot);
    await f.lauf(300, bot);
    await marke('Nacht');
    await tisch(3, 'hops');
    await f.vor(2050, bot);
    await f.sag(
      'Und um Mitternacht ist alles federleicht.',
      'Um Mitternacht ist alles **federleicht**.'
    );
    await f.satz(bot);
    await f.lauf(200, bot);

    // 5. Angestoßen.
    await f.text('');
    await tisch(1, null, 1);
    await da(() => {
      const r = kloss.run();
      r.safe = 0;
      r.add('block', r.dist + r.pace * 1.9, 0);
      r.add('block', r.dist + r.pace * 1.9, 1);
      r.taskAt = r.stretch(r.dist + r.pace * 4.4, 2, null);
    });
    await f.vor(1450);
    await da(() => {
      kloss.run().safe = 0;
      kloss.view.fade = 0;
    });
    await f.bis(() => kloss.run().safe > 1.5, 4000);
    await marke('Rums');
    await f.sag(
      'Rums! Das kostet ein Herz, und weiter geht’s.',
      'Rums! Das kostet **ein Herz**, und weiter geht’s.'
    );
    await f.satz(bot);

    // 6. Das Ende gehört dem Riesen: eine Festtafel ohne Schnitt, bis vor die Torte.
    await tisch(2, null, 2);
    await f.vor(1500);
    await aufgabe(2);
    await f.vor(1200);
    await nah(3.8);
    i = await info();
    await marke(`${i.a} mal ${i.b}`);
    await f.sag(
      `Zwei waren schon richtig. Jetzt die dritte: ${zahl(i.a)} mal ${zahl(i.b)}!`,
      `Zwei richtig. Jetzt **die dritte**: ${i.a}&nbsp;·&nbsp;${i.b}`
    );
    await f.lauf(900, huepf);
    await tipp();
    await f.bis(() => kloss.run().giant, 9000);
    await marke('RIESE');
    o = { denk: 0.2 };
    await wachse(900);
    await f.sag(
      'Jetzt ist er der Riese und jagt die goldenen Kannen.',
      'Jetzt ist er **der Riese** und jagt **goldene Kannen**.'
    );
    await f.satz(bot);
    await f.sag(
      'Und jetzt du: Mach ihn riesig!',
      'Und jetzt du: **Mach ihn riesig!**'
    );
    await f.bis(
      () => {
        const r = kloss.run(),
          t = r.items.find(i => i.kind === 'torte');
        return !r.giant || t.z - r.dist < 7;
      },
      9000,
      bot
    );
    await marke('vor der Torte');
    // Schluss vor der Torte, nicht dahinter: Danach deckt die Creme das Bild zu, und der Riese ist weg.
    f.tempo = 0.3;
    k = await wo();
    await f.zoom(k.x, k.y - 40, 1.2, 900);
    await f.bis(
      () => {
        const r = kloss.run(),
          t = r.items.find(i => i.kind === 'torte');
        return !r.giant || t.z - r.dist < 2.2;
      },
      3000,
      bot
    );
    f.tempo = 0;
    await f.satz();
    await f.lauf(500);
    await marke('Ende');
  }
);
