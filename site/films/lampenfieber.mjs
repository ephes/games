import { film } from './camera.mjs';

// Gespielt werden die mitgelieferten Lösungen aus platformer_js/src/levels/routes.json.
await film(
  {
    spiel: 'lampenfieber',
    stimme: 'erzaehler',
    quelle: 'platformer_js',
    speicher: {
      lampenfieber: {
        version: 1,
        stages: {},
        settings: {
          music: 0,
          sound: 8,
          shake: true,
          flashes: true,
          assist: false,
          lang: 'de'
        }
      }
    },
    bereit: () => !!window.game,
    vorbereiten: f =>
      f.js(async () => {
        const s = document.createElement('style');
        s.textContent =
          '#hud, #hint, #card, #touch, #screen { display: none !important }';
        document.head.append(s);
        const { unpackRoute } = await import('/src/core/route.ts'),
          { STAGES } = await import('/src/levels/index.ts'),
          wege = (await import('/src/levels/routes.json')).default;
        game.audio.unlock();
        // Die Musik kommt am Ende dazu; hier nur merken, wie sie klingen soll.
        window.merk = [];
        const mood = game.audio.mood.bind(game.audio);
        game.audio.mood = (dumpf, wild) => {
          mood(dumpf, wild);
          merk.push([__k.film, dumpf, wild]);
        };
        let keys = [],
          at = 0;
        game.input.read = () => keys[at++] ?? 0;
        window.tick = () => at;
        window.szene = (i, von) => {
          keys = unpackRoute(wege[STAGES[i].id].route);
          game.start(i);
          const w = game.debug.world;
          for (at = 0; at < von - 40; at++) w.step(keys[at]);
          w.events = [];
          game.debug.renderer.setWorld(w, i + 1);
          game.fade = 0;
        };
      }),
    laut: { effekte: 0.9, musik: 0.75 },
    // Dieselben Lieder wie im Spiel, aber ohne Neubeginn bei jedem Schnitt.
    async musik(f, lang, datei) {
      const b = await f.js(
        async ({ lang, lieder }) => {
          const K = __k,
            { default: _, ...m } = await import('/src/core/audio.ts'),
            A = Object.values(m).find(x => x.prototype?.mood);
          K.raf = [];
          K.timer.clear();
          K.audioT = 0;
          const a = new A();
          a.volumes(0.7, 0);
          a.play(lieder[0].name);
          a.unlock();
          let l = 1,
            j = 0;
          for (let i = 0; i < lang * 60; i++) {
            const t = i / 60 + 1e-3;
            if (lieder[l]?.t <= t) a.play(lieder[l++].name);
            while (merk[j]?.[0] <= t) j++;
            if (j) a.mood(merk[j - 1][1], merk[j - 1][2]);
            await K.schritt(1);
          }
          return K.wav();
        },
        { lang, lieder: f.lieder }
      );
      const { writeFileSync } = await import('node:fs');
      writeFileSync(datei, Buffer.from(b, 'base64'));
    }
  },
  async f => {
    const szene = async (i, von) => {
      await f.js(([i, v]) => szene(i, v), [i, von]);
      await f.vor(40);
    };
    const bis = t => f.bis(t => tick() >= t, t);

    f.lied('title');
    await szene(0, 40);
    const t = await f.titel(
      'Lampenfieber',
      'Ein Sprungspiel mit Licht',
      'hart'
    );
    await f.lauf(500);
    await f.sag('Das ist Lampenfieber.', '');
    await f.satz();
    await f.weg(t);
    f.lied('dusk');
    await szene(0, 40);
    await f.sag(
      'Der große Leuchtturm ist aus. Nur Docht, die kleine Kerze, brennt noch.',
      'Der Leuchtturm ist aus. Nur **Docht** brennt noch.'
    );
    await f.satz();

    // Der Wurf, langsam
    await szene(0, 340);
    await f.zoom(1.7, 560, 440, 0);
    await f.sag(
      'Docht kann seine Flamme werfen',
      'Docht kann seine **Flamme werfen** …'
    );
    await bis(459);
    f.tempo = 0.2;
    await f.knopf('X', 'werfen', 0.9);
    await bis(471);
    await f.sag(
      'und ihr hinterherspringen.',
      '… und ihr **hinterherspringen**.'
    );
    await f.knopf('X', 'hinterher', 0.9);
    await bis(484);
    f.tempo = 1;
    await f.satz();
    await szene(0, 1640);
    await f.zoom(1, 640, 360, 0);
    await f.sag('So kommt er über jeden Abgrund.');
    await bis(1850);
    await f.satz();

    // Licht verändert die Welt
    f.lied('woods');
    await szene(1, 1395);
    await f.sag(
      'Glimmersteine tragen nur, solange Licht auf sie fällt.',
      '**Glimmersteine** tragen nur, solange Licht auf sie fällt.'
    );
    await bis(1640);
    await f.satz();
    f.lied('caves');
    await szene(2, 740);
    await f.zoom(1.3, 640, 400, 0);
    await f.sag(
      'Tintensteine sind umgekehrt: Licht löst sie auf.',
      '**Tintensteine** sind umgekehrt: Licht löst sie auf.'
    );
    await bis(808);
    f.tempo = 0.4;
    await bis(850);
    f.tempo = 1;
    await bis(890);
    await f.satz();
    await szene(2, 1585);
    await f.zoom(1, 640, 360, 0);
    await f.sag(
      'Und jede Feuerlilie schenkt ihm noch einen Wurf in der Luft.',
      'Jede **Feuerlilie** schenkt ihm noch einen Wurf.'
    );
    await bis(1856);
    await f.satz();

    // Wer im Weg steht
    f.lied('woods');
    await szene(1, 425);
    await f.zoom(1.5, 640, 400, 0);
    await f.sag(
      'Löschhütchen wollen ihn ausmachen. Aber ihr Hut federt.',
      '**Löschhütchen** löschen ihn. Aber ihr Hut federt!'
    );
    await bis(535);
    f.tempo = 0.5;
    await bis(578);
    f.tempo = 1;
    await f.satz();
    f.lied('storm');
    await szene(3, 1060);
    await f.zoom(1.5, 640, 440, 0);
    await f.sag(
      'An den Klippen lauern Schatten.',
      'An den Klippen lauern **Schatten**.'
    );
    await bis(1225);
    await f.satz();
    f.lied('tower');
    await szene(4, 400);
    await f.zoom(1, 640, 360, 0);
    await f.sag(
      'Dann geht es den Leuchtturm hinauf.',
      'Dann geht es den **Leuchtturm** hinauf.'
    );
    await bis(600);
    await f.satz();
    f.lied('boss');
    await szene(5, 100);
    await f.sag(
      'Und ganz oben wartet der Löscher.',
      'Und ganz oben wartet der **Löscher**.'
    );
    await bis(425);
    await f.satz();

    f.lied('title');
    await szene(0, 1330);
    await f.titel('Lampenfieber', 'Am Rechner und am Handy, direkt im Browser');
    await f.sag(
      'Sechs Level, am Rechner und am Handy, direkt im Browser.',
      'Sechs Level. Kostenlos und ohne Anmeldung.'
    );
    await f.satz();
    await f.lauf(1200);
  }
);
