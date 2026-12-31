// Film je Spiel: echte Szenen Bild für Bild, dazu Text, Stimme, Spielton und Spielmusik. Siehe ../README.md
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
const hier = path.dirname(fileURLToPath(import.meta.url)),
  FPS = 60;
const repo = path.resolve(hier, '../..'),
  out = path.resolve(hier, '../out');
const lies = f => fs.readFileSync(path.join(hier, f), 'utf8');
const dauer = f =>
  +execFileSync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'csv=p=0',
    f
  ]).toString();

const fassung = [
  'voice.py',
  'voices/erzaehler.wav',
  'voices/erzaehlerin.wav'
].map(f => fs.readFileSync(path.join(hier, f)));
let mund, antwort;
/** Spricht einen Satz oder nimmt den schon gesprochenen. wer: 'erzaehler' oder 'erzaehlerin'; welcher Versuch gilt, steht in voices/takes.json. */
export async function stimme(text, wer) {
  const versuch = JSON.parse(lies('voices/takes.json'))[wer][text] ?? 0,
    h = createHash('sha1');
  for (const x of fassung) h.update(x);
  const aus = path.join(
    out,
    'voice',
    h
      .update(wer + versuch + text)
      .digest('hex')
      .slice(0, 16) + '.wav'
  );
  if (process.env.SAETZE)
    fs.appendFileSync(process.env.SAETZE, JSON.stringify({ wer, text }) + '\n');
  if (!fs.existsSync(aus)) {
    fs.mkdirSync(path.dirname(aus), { recursive: true });
    if (!mund) {
      mund = spawn(
        'uv',
        ['run', '-q', '--script', path.join(hier, 'voice.py')],
        {
          stdio: ['pipe', 'pipe', 'inherit'],
          env: { ...process.env, HF_HUB_DISABLE_PROGRESS_BARS: '1' }
        }
      );
      readline
        .createInterface({ input: mund.stdout })
        .on('line', z => z.startsWith('FERTIG') && antwort.gut());
      mund.on('close', c => c && antwort?.schlecht(new Error('voice.py')));
    }
    const p = new Promise((gut, schlecht) => (antwort = { gut, schlecht }));
    mund.stdin.write(JSON.stringify({ text, wer, versuch, aus }) + '\n');
    await p;
  }
  return { aus, s: dauer(aus) };
}

/** Bild, Spielton, Musik und gesprochene Sätze zu einem Film; unter der Stimme wird das Spiel leiser. */
export function mische({
  roh,
  tonDatei,
  musikDatei,
  worte,
  lang,
  aus,
  effekte = 1,
  musik = 0.8,
  sprache = 1.6
}) {
  const ein = ['-f', 's16le', '-ar', '48000', '-ac', '2'];
  const stimmen = worte.flatMap(w => ['-i', w.aus]);
  const filter = [
    `[1:a]volume=${effekte}[e]`,
    `[2:a]volume=${musik}[m]`,
    '[e][m]amix=2:normalize=0[spiel]',
    ...worte.map(
      (w, i) =>
        `[${i + 3}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(w.t * 1000)}:all=1[s${i}]`
    ),
    ...(worte.length
      ? [
          `${worte.map((_, i) => `[s${i}]`).join('')}amix=${worte.length}:normalize=0,apad=whole_dur=${lang},volume=${sprache},asplit[s][k]`,
          '[spiel][k]sidechaincompress=threshold=0.02:ratio=5:attack=40:release=350[d]',
          '[d][s]amix=2:normalize=0[x]'
        ]
      : ['[spiel]anull[x]']),
    `[x]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,afade=t=out:st=${Math.max(0, lang - 0.8)}:d=0.8[a]`
  ].join(';');
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-i',
      roh,
      ...ein,
      '-i',
      tonDatei,
      ...ein,
      '-i',
      musikDatei,
      ...stimmen,
      '-filter_complex',
      filter,
      '-map',
      '0:v',
      '-map',
      '[a]',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '160k',
      '-t',
      String(lang),
      '-movflags',
      '+faststart',
      aus
    ],
    { stdio: 'inherit' }
  );
}

/** Nach dem letzten Satz, sonst läuft die Stimme weiter. */
export function schweig() {
  mund?.stdin.end();
  mund = null;
}

/**
 * o: { spiel, stimme, save: {...}, seed, breite, hoehe (Größe des Spiels), bilder: [Sekunden] }
 * Aufruf mit --probe: 15 Bilder je Sekunde und halbe Größe; --bilder 3,8.5: nur diese Standbilder.
 */
export async function film(o, drehbuch) {
  const arg = process.argv,
    probe = arg.includes('--probe'),
    nur = arg.includes('--bilder')
      ? arg[arg.indexOf('--bilder') + 1].split(',').map(Number)
      : null;
  const jedes = probe ? 4 : 1,
    dichte = probe ? 1.25 : 2.5,
    aus = path.join(out, o.spiel + '.mp4'),
    dir = path.dirname(aus);
  fs.mkdirSync(dir, { recursive: true });
  const req = createRequire(repo + '/package.json');
  const { chromium } = req('playwright');
  const { createServer } = await import(
    pathToFileURL(req.resolve('vite')).href.replace(
      /index\.cjs$/,
      'dist/node/index.js'
    )
  );
  const vite = await createServer({
    root: repo,
    configFile: false,
    base: './',
    server: {
      host: '127.0.0.1',
      port: 0,
      hmr: false,
      watch: null,
      open: false
    },
    cacheDir: path.join(dir, '.vite'),
    logLevel: 'error'
  });
  await vite.listen();
  const url = vite.resolvedUrls.local[0];
  const browser = await chromium.launch({
    args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist']
  });
  const roh = aus.replace(/\.mp4$/, '.roh.mp4');
  try {
    const ctx = await browser.newContext({
      viewport: { width: 432, height: 768 },
      deviceScaleFactor: dichte,
      hasTouch: true,
      locale: 'de-DE'
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    const fehler = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.addInitScript({ content: lies('clock.js') });
    await page.route('**/__buehne', r =>
      r.fulfill({ contentType: 'text/html', body: lies('stage.html') })
    );
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 432,
      height: 768,
      deviceScaleFactor: dichte,
      mobile: false
    });
    await page.goto(url + '__buehne');
    const B = o.breite ?? 432,
      H = o.hoehe ?? 632,
      mass = 432 / B,
      hoch = Math.min(632, H * mass);
    await page.evaluate(
      ([s, u, b, h, m, hoch, seed]) => {
        localStorage.setItem('malzeit', s);
        const f = document.querySelector('iframe');
        f.name = 'spiel:' + seed;
        f.width = b;
        f.height = h;
        f.style.transform = `scale(${m})`;
        window.B.mass = m;
        document.getElementById('rahmen').style.height = hoch + 'px';
        document.getElementById('text').style.height = 768 - hoch + 'px';
        f.src = u;
      },
      [
        JSON.stringify({
          v: 1,
          rows: [2, 5, 10],
          upTo: 10,
          facts: {},
          ...o.save,
          music: false,
          sound: true
        }),
        `${url}#${o.spiel}`,
        B,
        H,
        mass,
        hoch,
        o.seed ?? 1
      ]
    );
    await page.waitForFunction(() =>
      document.querySelector('iframe').contentDocument?.querySelector('h1')
    );
    await page.evaluate(() => document.fonts.ready.then(() => 1));
    const spiel = page.frames().find(f => f !== page.mainFrame());
    // Welches Lied das Spiel wann spielt, merken; die Musik wird am Ende ohne Schnitte gerechnet.
    await spiel.evaluate(async () => {
      const { Audio } = await import('/src/core/audio.ts');
      const p = Audio.prototype.play;
      Audio.prototype.play = function (s) {
        window.__k.lieder.push([window.__k.film, s]);
        return p.call(this, s);
      };
    });
    let nr = 0,
      tempo = 1,
      ff;
    const bleibt = [],
      worte = [];
    if (!nur)
      ff = spawn(
        'ffmpeg',
        [
          '-v',
          'error',
          '-y',
          '-f',
          'image2pipe',
          '-c:v',
          'mjpeg',
          '-r',
          String(FPS / jedes),
          '-i',
          '-',
          '-vf',
          'scale=in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p',
          '-c:v',
          'libx264',
          '-preset',
          probe ? 'veryfast' : 'medium',
          '-crf',
          probe ? '26' : '21',
          '-profile:v',
          'high',
          '-color_primaries',
          'bt709',
          '-color_trc',
          'bt709',
          '-colorspace',
          'bt709',
          '-g',
          '60',
          roh
        ],
        { stdio: ['pipe', 'inherit', 'inherit'] }
      );
    const foto = async (q = 93) =>
      Buffer.from(
        (
          await cdp.send('Page.captureScreenshot', {
            format: 'jpeg',
            quality: q
          })
        ).data,
        'base64'
      );
    const wo = async z => {
      if (Array.isArray(z)) return { x: z[0] * mass, y: z[1] * mass };
      const b = await (
        typeof z === 'string' ? spiel.locator(z).first() : z
      ).boundingBox();
      if (!b) throw new Error('nicht zu sehen: ' + z);
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    const f = {
      page,
      spiel,
      get t() {
        return nr / FPS;
      },
      set tempo(v) {
        tempo = v;
      },
      get tempo() {
        return tempo;
      },
      /** Im Spiel ausführen, z. B. f.js(() => window.kloss.run().dist) */
      js: (fn, a) => spiel.evaluate(fn, a),
      async bild() {
        const a = await spiel.evaluate(
          async ([t, film]) => {
            const K = window.__k;
            K.film = film;
            const a = K.audioT;
            await K.schritt(t);
            return a;
          },
          [tempo, nr / FPS]
        );
        bleibt.push(a);
        await page.evaluate(t => B.zeig(t), nr / FPS);
        if (nur) {
          if (nur.some(s => Math.round(s * FPS) === nr)) {
            const p = aus.replace(/\.mp4$/, `-${(nr / FPS).toFixed(1)}.jpg`);
            fs.writeFileSync(p, await foto(80));
            console.log(p);
          }
        } else if (nr % jedes === 0 && !ff.stdin.write(await foto()))
          await new Promise(r => ff.stdin.once('drain', r));
        nr++;
      },
      /** ms filmen; jeBild wird vor jedem Bild gerufen (Spieler steuern) */
      async lauf(ms, jeBild) {
        const e = nr + Math.round((ms / 1000) * FPS);
        while (nr < e) {
          if (jeBild && (await jeBild()) === false) return;
          await f.bild();
        }
      },
      /** filmen, bis pruef() im Spiel wahr ist */
      async bis(pruef, hoechstens = 15000, jeBild) {
        const e = nr + (hoechstens / 1000) * FPS;
        while (!(await spiel.evaluate(pruef))) {
          if (nr > e) throw new Error('kam nicht: ' + pruef);
          if (jeBild) await jeBild();
          await f.bild();
        }
      },
      /** Zeit vergehen lassen, ohne zu filmen (Schnitt) */
      async vor(ms, jeBild) {
        for (let i = 0; i < (ms / 1000) * FPS; i++) {
          if (jeBild && (await jeBild()) === false) return;
          await spiel.evaluate(() => window.__k.schritt(1));
        }
      },
      /** Sprechen und Text unten zeigen. Kehrt sofort zurück, liefert die Dauer; zu Ende filmen mit f.satz(). Sternchen **fett** nur im Bild. */
      async sag(gesprochen, text = gesprochen, { nach = 0.25 } = {}) {
        await f.satz();
        const s = await stimme(gesprochen, o.stimme);
        worte.push({ ...s, t: nr / FPS });
        if (text !== null) await f.text(text);
        f.ende = nr + Math.round((s.s + nach) * FPS);
        return s.s;
      },
      ende: 0,
      async satz(jeBild) {
        while (nr < f.ende) {
          if (jeBild) await jeBild();
          await f.bild();
        }
      },
      async text(html) {
        await page.evaluate(
          h => {
            B.weg(B.unten);
            B.unten = h
              ? B.neu(h, '', {}, 'auf', undefined, 'text')
              : undefined;
          },
          html.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
        );
      },
      /** Freies Teil über dem Bild, stil in Bühnenpunkten (432 x 768). Liefert eine Nummer für f.weg(). */
      teil: (html, klasse = '', stil = {}, art = 'auf', sek) =>
        page.evaluate(
          ([h, k, s, a, d]) =>
            B.neu(h, k, s, a, d === null ? undefined : B.t + d),
          [html, klasse, stil, art, sek ?? null]
        ),
      weg: id => page.evaluate(i => B.weg(i), id),
      titel: (h, p) =>
        f.teil(
          `<div class="blatt"><h1>${h}</h1><p>${p}</p></div>`,
          'voll',
          {},
          'blende'
        ),
      async ring(z, r = 50, sek = 1.5) {
        const p = await wo(z);
        return f.teil(
          '',
          'ring',
          {
            left: p.x - r + 'px',
            top: p.y - r + 'px',
            width: 2 * r + 'px',
            height: 2 * r + 'px'
          },
          'puls',
          sek
        );
      },
      /** z = Selektor im Spiel, Locator oder [x, y] in Spielpunkten; echter Fingertipp mit sichtbarem Finger */
      async tippe(z) {
        const p = await wo(z);
        await f.teil(
          '',
          'finger',
          { left: p.x + 'px', top: p.y + 'px' },
          'blende',
          0.3
        );
        await f.lauf(120);
        await page.touchscreen.tap(p.x, p.y);
      },
      async wisch(von, nach, ms = 130) {
        const a = await wo(von),
          b = await wo(nach),
          n = Math.max(2, Math.round((ms / 1000) * FPS));
        const send = (type, p) =>
          cdp.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: p ? [p] : []
          });
        const id = await f.teil(
          '',
          'finger',
          { left: a.x + 'px', top: a.y + 'px' },
          'blende'
        );
        await send('touchStart', a);
        for (let i = 1; i <= n; i++) {
          const p = {
            x: a.x + ((b.x - a.x) * i) / n,
            y: a.y + ((b.y - a.y) * i) / n
          };
          await send('touchMove', p);
          await page.evaluate(
            ([i, p]) => {
              const e = B.teile[i].e;
              e.style.left = p.x + 'px';
              e.style.top = p.y + 'px';
            },
            [id, p]
          );
          await f.bild();
        }
        await send('touchEnd');
        await f.weg(id);
      },
      taste: k => page.keyboard.press(k),
      /** Bild heranfahren: Punkt in Spielpunkten, Vergrößerung, Dauer */
      zoom: (x, y, g, ms = 600) =>
        page.evaluate(
          ([x, y, g, d]) => {
            B.zoom = {
              von: B.t,
              dauer: d,
              a: B.ist ?? 1,
              b: g,
              x: g === 1 && B.zoom ? B.zoom.x : x,
              y: g === 1 && B.zoom ? B.zoom.y : y
            };
          },
          [x * mass, y * mass, g, ms / 1000]
        )
    };
    await spiel.evaluate(() =>
      document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
    );
    await drehbuch(f);
    await f.satz();
    const lang = nr / FPS;
    if (fehler.length) console.error('FEHLER IM SPIEL:', fehler.join('\n'));
    if (nur) return;
    ff.stdin.end();
    await new Promise((r, x) =>
      ff.on('close', c => (c ? x(new Error('ffmpeg')) : r()))
    );
    // Spielton: nur die gefilmten Stücke, an den Schnitten kurz geblendet.
    const pcm = await spiel.evaluate(() => window.__k.wav());
    const start = await spiel.evaluate(() => window.__k.tonStart ?? 0);
    const n = nr * 800,
      ton = new Int16Array(n * 2);
    if (pcm) {
      const b = Buffer.from(pcm, 'base64'),
        q = new Int16Array(b.buffer, b.byteOffset, b.length / 2);
      for (let i = 0; i < nr; i++) {
        const a = Math.round((bleibt[i] - start) * 48000),
          schnitt = i && Math.abs(bleibt[i] - bleibt[i - 1] - 1 / FPS) > 0.002,
          bald =
            i + 1 < nr && Math.abs(bleibt[i + 1] - bleibt[i] - 1 / FPS) > 0.002;
        for (let j = 0; j < 800; j++) {
          const g = Math.min(schnitt ? j / 400 : 1, bald ? (800 - j) / 400 : 1);
          if (a + j >= 0)
            for (const c of [0, 1])
              ton[2 * (i * 800 + j) + c] = (q[2 * (a + j) + c] || 0) * g;
        }
      }
    }
    const tonDatei = roh + '.ton',
      musikDatei = roh + '.musik';
    fs.writeFileSync(tonDatei, Buffer.from(ton.buffer));
    // Musik des Spiels, durchgehend.
    const musik = await spiel.evaluate(async lang => {
      const K = window.__k,
        lieder = K.lieder;
      K.audio = null;
      K.audioT = 0;
      const { Audio } = await import('/src/core/audio.ts');
      const a = new Audio();
      const play = Object.getPrototypeOf(a).play;
      const zeiten = lieder.filter(
        ([, s], i) => i === 0 || s !== lieder[i - 1][1]
      );
      a.set(true, true);
      K.timer.clear();
      K.raf = [];
      a.unlock();
      let i = 0;
      while (i < zeiten.length && zeiten[i][0] <= 0.01) i++;
      if (i) play.call(a, zeiten[i - 1][1]);
      for (let n = 0; n < lang * 60; n++) {
        while (i < zeiten.length && zeiten[i][0] <= n / 60)
          play.call(a, zeiten[i++][1]);
        await K.schritt(1);
      }
      return K.wav();
    }, lang);
    fs.writeFileSync(musikDatei, Buffer.from(musik, 'base64'));
    mische({ roh, tonDatei, musikDatei, worte, lang, aus, ...o });
    for (const d of [roh, tonDatei, musikDatei]) fs.rmSync(d);
    console.log(
      `${aus}: ${lang.toFixed(1)} s, ${(fs.statSync(aus).size / 1e6).toFixed(1)} MB`
    );
  } finally {
    schweig();
    await browser.close();
    await vite.close();
  }
}
