import { webfilm, startbild } from './camera/film.mjs';
// Beginnt wie bei einem neuen Kind: kein Rekord, kein Küken, kein Tier.
await webfilm(
  {
    spiel: 'eieruhr',
    stimme: 'erzaehlerin',
    seed: 11,
    save: { rows: [2, 5, 10], upTo: 10 }
  },
  async f => {
    const soll = () => f.js(() => eieruhr.quiz().task.result);
    const tippe = async zahl => {
      for (const z of String(zahl)) {
        await f.tippe(`.key[aria-label="${z}"]`);
        await f.lauf(110);
      }
    };
    // Ein Kind, das die Reihe kann: kurz schauen, dann tippen.
    const loese = async (denken = 420) => {
      await f.lauf(denken);
      await tippe(await soll());
    };
    // Dasselbe ungefilmt.
    const weiter = async (n, ms = 2300) => {
      for (let i = 0; i < n; i++) {
        await f.vor(ms);
        for (const z of String(await soll())) {
          await f.taste(z);
          await f.vor(100);
        }
      }
    };
    // Ein anderer Spielstand: hinaus zur Übersicht, wie aus einem zweiten Fenster gespeichert, wieder hinein.
    const stand = async s => {
      await f.js(() => {
        location.hash = '';
      });
      await f.vor(200);
      await f.js(s => {
        const d = { ...JSON.parse(localStorage.getItem('malzeit')), ...s };
        localStorage.setItem('malzeit', JSON.stringify(d));
        dispatchEvent(new Event('storage'));
        location.hash = '#eieruhr';
      }, s);
      await f.vor(300);
    };

    // Das erste Ei
    await f.vor(200);
    await f.taste('Enter');
    await f.vor(3300);
    await weiter(4);
    await f.vor(900);
    await f.sag(
      'Da guckt jemand aus dem Ei!',
      'Da guckt jemand **aus dem Ei!**',
      { nach: 0.05 }
    );
    await loese(600);
    await f.satz();
    await f.sag(
      'Ein Pinguin! Solange du guckst, steht die Uhr still.',
      'Ein Pinguin! Solange du guckst, **steht die Uhr**.'
    );
    await f.satz();
    await f.lauf(200);

    const t = await f.titel('Eieruhr', 'Rechnen, bis es klingelt.');
    await f.text('');
    await f.sag('Das ist die Eieruhr. Rechnen, bis es klingelt!', null);
    await f.satz();
    await f.weg(t);

    await f.sag(
      'Jedes richtige Ergebnis ist ein Küken. Du tippst, und es geht sofort weiter.',
      'Jedes richtige Ergebnis ist **ein Küken**.'
    );
    while (f.t * 60 < f.ende - 40) await loese(380);
    await f.satz();

    // Schnitt zu einer schwereren Aufgabe
    await f.lauf(0);
    while (
      (await f.js(() => {
        const t = eieruhr.quiz().task;
        return (
          (Math.min(t.a, t.b) < 5 && t.result < 30) ||
          t.result % 10 === 0 ||
          eieruhr.quiz().right === 14
        );
      })) &&
      (await f.js(() => eieruhr.quiz().right)) < 28
    )
      await weiter(1, 700);
    await f.vor(3000);
    await f.lauf(250);

    // Ein Fehler
    await f.sag(
      'Falsch getippt? Die Uhr wartet, und du siehst, was richtig ist.',
      'Falsch getippt? **Die Uhr wartet**, und du siehst, was richtig ist.'
    );
    await f.lauf(500);
    await tippe((await soll()) + 2);
    await f.tippe('.key.ok');
    await f.bis(() => eieruhr.quiz().look === 0);
    await loese(250);
    await f.satz();

    // Das Siegel
    await stand({
      rows: [7, 8],
      games: { eieruhr: { best: 14, chicks: 26, seals: { 2: 3, 5: 2 } } }
    });
    await f.sag(
      'Keine Lust auf Uhr? Dann rechne eine ganze Reihe und hol dir ein Siegel.',
      'Keine Lust auf Uhr? **Eine ganze Reihe** gibt ein Siegel.'
    );
    await f.lauf(1300);
    await f.tippe('.table >> nth=6');
    await f.lauf(500);
    await weiter(8, 700);
    await f.vor(1900);
    await loese(250);
    await loese(300);
    await f.satz();
    await f.lauf(350);
    await f.taste('Escape');
    await f.lauf(1500);

    // Ein paar Runden später
    await stand({
      games: { eieruhr: { best: 22, chicks: 90, seals: { 2: 3, 5: 2, 7: 3 } } }
    });
    await f.taste('Enter');
    await f.vor(3300);
    await weiter(21, 1800);
    await f.vor(1200);
    await f.sag(
      'Ein paar Runden später: Der Rekord ist zweiundzwanzig.',
      '**Ein paar Runden später.** Der Rekord ist 22.'
    );
    await loese(900);
    await f.satz();
    await loese(300);
    await f.lauf(500);
    await f.sag(
      'Dreiundzwanzig! Das gibt eine Krone.',
      '**23!** Das gibt eine Krone.'
    );
    await f.satz();
    await f.vor(800);
    while (await f.js(() => eieruhr.quiz().left > 8)) {
      if (await f.js(() => eieruhr.quiz().right < 24)) await weiter(1, 1500);
      else await f.vor(100);
    }
    await f.sag(
      'Zum Schluss wird die Musik schneller.',
      'Letzte Sekunden: **Die Musik wird schneller.**'
    );
    await loese(700);
    await f.lauf(1500);
    while (await f.js(() => eieruhr.quiz().left > 1.6)) await loese(700);
    await f.bis(() => eieruhr.quiz().done);
    await f.lauf(250);
    await f.sag(
      'Ring, ring! Und alle, die je geschlüpft sind, tanzen mit.',
      '**Ring, ring!** Alle, die je geschlüpft sind, tanzen mit.'
    );
    await f.lauf(2300);
    await startbild(f);
    await f.bis(() => document.querySelector('.hatched'));
    await f.satz();
    await f.sag(
      'Und wer sitzt im nächsten Ei?',
      'Und **wer sitzt im nächsten Ei?**'
    );
    await f.ring('.hatched .portrait:nth-last-child(2)', 27, 1.8);
    await f.satz();
    await f.lauf(700);
  }
);
