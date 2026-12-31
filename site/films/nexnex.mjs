import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { film } from './camera.mjs';

// Gespielt werden die mitgelieferten Lösungen aus nexnex/levels/runs.
const nexnex = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../nexnex'
);
const LEVEL = JSON.parse(
  fs.readFileSync(path.join(nexnex, 'assets/nexnex.ldtk'), 'utf8')
).levels.map(l => l.identifier);
const TASTEN = {
  L: 'ArrowLeft',
  R: 'ArrowRight',
  U: 'ArrowUp',
  D: 'ArrowDown',
  J: 'Space',
  X: 'KeyX'
};
// Datei und Lautstärke wie in nexnex/src/game/audio.rs
const LIEDER = {
  title: ['music_title.mp3', 0.42],
  forest: ['music_forest.ogg', 0.95],
  ruins: ['music_ruins.mp3', 0.53],
  chase: ['music_chase.ogg', 0.26]
};
/** '12R 30RJ' heißt: 12 Bilder rechts, dann 30 rechts und springen. */
const lies = t =>
  t
    .trim()
    .split(/\s+/)
    .flatMap(w => {
      const [, n, k] = w.match(/^(\d+)(.*)$/);
      return Array(+n).fill(k);
    });
const weg = i =>
  lies(fs.readFileSync(path.join(nexnex, `levels/runs/0${i}.run`), 'utf8'));

/** Alle Hinweistexte, so geschrieben wie in der Leveldatei. */
const schilder = () =>
  JSON.parse(fs.readFileSync(path.join(nexnex, 'assets/nexnex.ldtk'), 'utf8'))
    .levels.flatMap(l => l.layerInstances.flatMap(s => s.entityInstances))
    .filter(e => e.__identifier === 'Sign')
    .map(e => e.fieldInstances.find(f => /de$/.test(f.__identifier)).__value)
    .map(t =>
      JSON.stringify(t)
        .slice(1, -1)
        .replace(
          /[^ -~]/g,
          c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')
        )
    );

let keys = null,
  at = 0;
await film(
  {
    spiel: 'nexnex',
    stimme: 'erzaehlerin',
    fertig: 'nexnex/dist',
    speicher: {
      'nexnex-save': {
        levels: Object.fromEntries(
          LEVEL.map(id => [
            id,
            { done: true, ticks: 1, glimmers: 99, stars: 7 }
          ])
        ),
        german: true,
        music: 0,
        sound: 8,
        deaths: 0
      }
    },
    bereit: () => document.querySelector('#wait')?.hidden,
    // Die Hinweise im Level stören, wenn darunter schon ein Satz steht. Die
    // Level stecken als Text im Programm: dort werden sie zu Leerzeichen.
    vorher: page =>
      page.route('**/*.wasm', async w => {
        const r = await w.fetch(),
          b = await r.body();
        for (const s of schilder()) {
          const i = b.indexOf(s);
          if (i < 0) throw new Error('Hinweis nicht gefunden: ' + s);
          b.fill(' ', i, i + s.length);
        }
        await w.fulfill({ response: r, body: b });
      }),
    vorbereiten: async f => {
      await f.js(
        namen => {
          const an = new Set();
          window.halten = codes => {
            const ziel = document.querySelector('#nexnex'),
              sende = (art, code) =>
                ziel.dispatchEvent(
                  new KeyboardEvent(art, {
                    code,
                    key: namen[code] ?? code,
                    bubbles: true,
                    cancelable: true
                  })
                );
            for (const c of an)
              if (!codes.includes(c)) an.delete(c) && sende('keyup', c);
            for (const c of codes)
              if (!an.has(c)) an.add(c) && sende('keydown', c);
          };
        },
        { Space: ' ', KeyX: 'x' }
      );
      // Bilder und Schriften kommen erst nach und nach an.
      for (let i = 0; i < 60; i++) {
        await f.vor(5);
        await new Promise(r => setTimeout(r, 20));
      }
    },
    vorBild: async (f, tempo) => {
      if (!keys) return;
      const k = keys[Math.floor(at + 1e-6)] ?? '';
      at += tempo;
      await f.js(
        c => halten(c),
        [...k].map(x => TASTEN[x])
      );
    },
    laut: { effekte: 1, musik: 0.5 },
    async musik(f, lang, datei) {
      const l = f.lieder.map((x, i) => ({
        ...x,
        bis: f.lieder[i + 1]?.t ?? lang
      }));
      execFileSync('ffmpeg', [
        ...'-v error -y'.split(' '),
        ...l.flatMap(x => [
          '-stream_loop',
          '-1',
          '-i',
          path.join(nexnex, 'assets/audio', LIEDER[x.name][0])
        ]),
        '-filter_complex',
        l
          .map((x, i) => {
            const d = x.bis - x.t + 0.6;
            return `[${i}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${d},volume=${LIEDER[x.name][1]},afade=t=in:d=0.3,afade=t=out:st=${d - 0.6}:d=0.6,adelay=${Math.round(x.t * 1000)}:all=1[m${i}];`;
          })
          .join('') +
          l.map((_, i) => `[m${i}]`).join('') +
          `amix=${l.length}:normalize=0,apad=whole_dur=${lang}`,
        ...`-t ${lang} -f s16le -ar 48000 -ac 2`.split(' '),
        datei
      ]);
    }
  },
  async f => {
    const druck = async code => {
      await f.js(c => halten([c]), code);
      await f.vor(1);
      await f.js(() => halten([]));
      await f.vor(2);
    };
    let erstes = true;
    /** Öffnet Level i über das Menü und spielt bis zur Szene. */
    const szene = async (i, von, spiel = weg(i)) => {
      keys = null;
      await f.js(() => halten([]));
      await f.vor(2);
      if (!erstes) {
        await druck('Escape');
        for (let n = 0; n < 3; n++) await druck('ArrowDown');
      } else await druck('ArrowDown');
      erstes = false;
      await druck('Enter');
      for (let n = 1; n < i; n++) await druck('ArrowDown');
      await f.js(() => halten(['Enter']));
      await f.vor(1);
      keys = spiel;
      at = 0;
      await f.vor(von);
    };
    const bis = async t => {
      while (at < t - 1e-6) await f.bild();
    };

    // Titel ohne Punkteanzeige und Levelnamen dahinter
    f.lied('title');
    await szene(1, 215);
    await f.zoom(1.3, 640, 460, 0);
    const t = await f.titel(
      '<span style="color:#fff">Nex</span>Nex',
      'Tausch den Platz mit dem Licht',
      'hart'
    );
    await f.lauf(400);
    await f.sag('Das ist NexNex.', '');
    await f.satz();
    await f.weg(t);

    // Der Tausch: erst beide zeigen, dann langsam tauschen, dann oben landen
    f.lied('forest');
    await szene(
      1,
      290,
      weg(1).slice(0, 176).concat(lies('30R 100 40R 104 2X 70R 30'))
    );
    await f.zoom(1.5, 600, 302, 0);
    await f.sag('Dieser Fuchs kann nur einen Trick.');
    await bis(396);
    await f.satz();
    await f.sag(
      'Er tauscht den Platz mit allem, was türkis leuchtet.',
      'Er **tauscht den Platz** mit allem, was türkis leuchtet.'
    );
    await bis(449);
    f.tempo = 0.25;
    await f.knopf('X', 'tauschen', 1.6);
    await bis(470);
    f.tempo = 1;
    await bis(530);
    await f.satz();
    await szene(1, 555);
    await f.zoom(1.2, 640, 362, 0);
    await f.sag(
      'Das geht auch mitten im Sprung.',
      'Das geht auch **mitten im Sprung**.'
    );
    await bis(672);
    await f.satz();

    await szene(2, 170, lies('170').concat(weg(2)));
    await f.zoom(1.45, 560, 330, 0);
    await f.sag(
      'Kisten halten ihm die Türen auf.',
      '**Kisten** halten ihm die Türen auf.'
    );
    await bis(217);
    f.tempo = 0.5;
    await bis(240);
    f.tempo = 1;
    await bis(285);
    await f.satz();
    f.lied('ruins');
    await szene(3, 205);
    await f.zoom(1.5, 640, 400, 0);
    await f.sag(
      'Sogar mit den Krabblern lässt sich tauschen.',
      'Sogar mit den **Krabblern** lässt sich tauschen.'
    );
    await bis(375);
    await f.satz();
    await szene(4, 410);
    await f.zoom(1.2, 640, 362, 0);
    await f.sag(
      'Durch Glas kommt er nicht. Sein Trick schon.',
      'Durch **Glas** kommt er nicht. Sein Trick schon.'
    );
    await bis(565);
    await f.satz();
    f.lied('forest');
    await szene(5, 712, weg(5).slice(0, 797).concat(lies('90R')));
    await f.zoom(1.3, 640, 340, 0);
    await f.sag(
      'Motten bringen ihn über den Abgrund.',
      '**Motten** bringen ihn über den Abgrund.'
    );
    await bis(725);
    f.tempo = 0.6;
    await bis(790);
    f.tempo = 1;
    await bis(858);
    await f.satz();

    // Der Fuchs wartet, bis die Dunkelheit fast bei ihm ist.
    f.lied('chase');
    await szene(
      7,
      1165,
      weg(7).slice(0, 830).concat(lies('400'), weg(7).slice(830))
    );
    await f.zoom(1.15, 640, 400, 0);
    await f.sag(
      'Später steigt die Dunkelheit.',
      'Später steigt die **Dunkelheit**.'
    );
    await bis(1320);
    await f.satz();
    await f.sag(
      'Dann hilft nur eins: schnell nach oben!',
      'Dann hilft nur eins: **schnell nach oben!**'
    );
    await bis(1475);
    await f.satz();
    await szene(9, 180);
    await f.zoom(1.4, 720, 420, 0);
    await f.sag(
      'Und am Ende wartet der Löscher.',
      'Und am Ende wartet der **Löscher**.'
    );
    await bis(268);
    f.tempo = 0.5;
    await bis(318);
    f.tempo = 1;
    await bis(345);
    await f.satz();

    f.lied('title');
    await szene(5, 260);
    await f.zoom(1.3, 640, 460, 0);
    await f.titel(
      '<span style="color:#fff">Nex</span>Nex',
      'Für Tastatur oder Gamepad, direkt im Browser'
    );
    await f.sag(
      'Neun Level, für Tastatur oder Gamepad, direkt im Browser.',
      'Neun Level und 24 Sterne. Kostenlos, ohne Anmeldung.'
    );
    await f.satz();
    await f.lauf(1000);
  }
);
