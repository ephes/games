// Filme im Querformat: das Spiel über die ganze Breite, darunter eine Zeile Text. Siehe README.md
// Stimme, gestellte Uhr und Mischung kommen aus ../../malzeit/films/camera.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mische, schweig, stimme } from '../../malzeit/films/camera/camera.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)),
  repo = path.resolve(hier, '../..'),
  out = path.join(hier, 'out'),
  FPS = 60;
const SCHRIFTEN = {
  'Fraunces.woff2': 'malzeit/assets/fonts',
  'GrenzeGotisch.woff2': 'platformer_js/assets/fonts',
  'PixelifySans-Bold.ttf': 'nexnex/assets/fonts'
};

/** Liefert einen fertig gebauten Ordner aus. */
async function regal(ordner) {
  const art = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.wasm': 'application/wasm'
  };
  const s = http.createServer((q, a) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname),
      f = path.join(ordner, u.endsWith('/') ? u + 'index.html' : u);
    fs.readFile(f, (e, b) =>
      e
        ? a.writeHead(404).end()
        : a
            .writeHead(200, {
              'content-type': art[path.extname(f)] ?? 'application/octet-stream'
            })
            .end(b)
    );
  });
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${s.address().port}/`,
    zu: () => (s.closeAllConnections(), s.close())
  };
}

/** Liefert den Quelltext über Vite aus; so bleibt window.game sichtbar. */
async function werkstatt(req, o) {
  const { createServer } = await import(
    pathToFileURL(req.resolve('vite')).href.replace(
      /index\.cjs$/,
      'dist/node/index.js'
    )
  );
  const v = await createServer({
    root: path.join(repo, o.quelle),
    configFile: false,
    base: './',
    server: {
      host: '127.0.0.1',
      port: 0,
      hmr: false,
      watch: null,
      open: false
    },
    cacheDir: path.join(out, '.vite-' + o.spiel),
    logLevel: 'error'
  });
  await v.listen();
  return { url: v.resolvedUrls.local[0], zu: () => v.close() };
}

/**
 * o: { spiel, stimme, quelle oder fertig (Ordner im Repo), speicher: { Schlüssel: Wert }, bereit (läuft im Spiel), vorbereiten(f), musik(f, sekunden, datei) }
 * --probe: 15 Bilder je Sekunde und klein; --bilder 3,8.5: nur diese Standbilder.
 */
export async function film(o, drehbuch) {
  const arg = process.argv,
    probe = arg.includes('--probe'),
    nur = arg.includes('--bilder')
      ? arg[arg.indexOf('--bilder') + 1].split(',').map(Number)
      : null;
  const jedes = probe ? 4 : 1,
    dichte = probe ? 0.75 : 1.5,
    aus = path.join(out, o.spiel + '.mp4'),
    roh = aus.replace(/\.mp4$/, '.roh.mp4');
  fs.mkdirSync(out, { recursive: true });
  const req = createRequire(path.join(repo, 'malzeit/package.json'));
  const { chromium } = req('playwright');
  const haus = o.fertig
      ? await regal(path.join(repo, o.fertig))
      : await werkstatt(req, o),
    url = haus.url;
  const browser = await chromium.launch({
    args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist']
  });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: dichte,
      locale: 'de-DE'
    });
    const page = await ctx.newPage(),
      fehler = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.addInitScript({
      path: path.join(repo, 'malzeit/films/camera/clock.js')
    });
    await page.route('**/__buehne', r =>
      r.fulfill({
        contentType: 'text/html',
        body: fs.readFileSync(path.join(hier, 'stage.html'), 'utf8')
      })
    );
    await page.route('**/__schrift/*', r => {
      const name = path.basename(new URL(r.request().url()).pathname);
      return r.fulfill({ path: path.join(repo, SCHRIFTEN[name], name) });
    });
    await o.vorher?.(page);
    await page.goto(url + '__buehne');
    await page.evaluate(
      ([spiel, speicher, u]) => {
        document.body.className = spiel;
        for (const [k, v] of Object.entries(speicher))
          localStorage.setItem(k, JSON.stringify(v));
        document.querySelector('iframe').src = u;
      },
      [o.spiel, o.speicher ?? {}, url]
    );
    const cdp = await ctx.newCDPSession(page);
    let spiel;
    while (
      !(spiel = page.frames().find(f => f.parentFrame() && f.url() === url))
    )
      await new Promise(r => setTimeout(r, 50));
    // Die Uhr des Spiels steht; manche Spiele brauchen sie zum Laden.
    for (let i = 0; !(await spiel.evaluate(o.bereit).catch(() => false)); i++) {
      if (i > 1500) throw new Error('Das Spiel startet nicht');
      await spiel.evaluate(() => window.__k?.schritt(1)).catch(() => {});
      await new Promise(r => setTimeout(r, 10));
    }
    await page.evaluate(async () => {
      for (const s of [
        '600 34px Fraunces',
        '700 99px Grenze',
        '700 99px Pixelify'
      ])
        await document.fonts.load(s);
    });
    let nr = 0,
      tempo = 1,
      ff;
    const bleibt = [],
      worte = [],
      lieder = [];
    if (!nur)
      ff = spawn(
        'ffmpeg',
        `-v error -y -f image2pipe -c:v mjpeg -r ${FPS / jedes} -i - -vf scale=in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p -c:v libx264 -preset ${probe ? 'veryfast' : 'medium'} -crf ${probe ? 24 : 18} -profile:v high -color_primaries bt709 -color_trc bt709 -colorspace bt709 -g 60`
          .split(' ')
          .concat(roh),
        { stdio: ['pipe', 'inherit', 'inherit'] }
      );
    const foto = async quality =>
      Buffer.from(
        (await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality }))
          .data,
        'base64'
      );
    const f = {
      page,
      spiel,
      ende: 0,
      lieder,
      get t() {
        return nr / FPS;
      },
      /** Zeitlupe: 0.4 */
      set tempo(v) {
        tempo = v;
      },
      /** Ab hier läuft diese Musik, ohne Lücke über alle Schnitte. */
      lied: name => lieder.push({ name, t: nr / FPS }),
      js: (fn, a) => spiel.evaluate(fn, a),
      async bild() {
        await o.vorBild?.(f, tempo);
        bleibt.push(
          await spiel.evaluate(
            async ([t, film]) => {
              const K = window.__k,
                a = K.audioT;
              K.film = film;
              await K.schritt(t);
              return a;
            },
            [tempo, nr / FPS]
          )
        );
        await page.evaluate(t => B.zeig(t), nr / FPS);
        if (nur) {
          if (nur.some(s => Math.round(s * FPS) === nr)) {
            const p = aus.replace(/\.mp4$/, `-${(nr / FPS).toFixed(1)}.jpg`);
            fs.writeFileSync(p, await foto(80));
            console.log(p);
          }
        } else if (nr % jedes === 0 && !ff.stdin.write(await foto(94)))
          await new Promise(r => ff.stdin.once('drain', r));
        nr++;
      },
      async lauf(ms) {
        const e = nr + Math.round((ms / 1000) * FPS);
        while (nr < e) await f.bild();
      },
      /** Filmen, bis pruef() im Spiel wahr ist. */
      async bis(pruef, a, hoechstens = 15) {
        const e = nr + hoechstens * FPS;
        while (!(await spiel.evaluate(pruef, a))) {
          if (nr > e) throw new Error('kam nicht: ' + pruef);
          await f.bild();
        }
      },
      /** Zeit vergehen lassen, ohne zu filmen. */
      async vor(bilder) {
        for (let i = 0; i < bilder; i++) {
          await o.vorBild?.(f, 1);
          await spiel.evaluate(() => window.__k.schritt(1));
        }
      },
      /** Sprechen und Text zeigen; kehrt sofort zurück. **fett** nur im Bild. */
      async sag(gesprochen, text = gesprochen, nach = 0.25) {
        await f.satz();
        const s = await stimme(gesprochen, o.stimme);
        worte.push({ ...s, t: nr / FPS });
        if (text !== null) await f.text(text);
        f.ende = nr + Math.round((s.s + nach) * FPS);
      },
      async satz() {
        while (nr < f.ende) await f.bild();
      },
      text: html =>
        page.evaluate(
          h => {
            // Hart wechseln, sonst stehen an Schnitten zwei Sätze übereinander.
            B.teile[B.unten]?.e.remove();
            B.unten = h ? B.neu(h, '', 'hart', undefined, 'text') : undefined;
          },
          html.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
        ),
      teil: (html, klasse, art = 'blende', sek) =>
        page.evaluate(
          ([h, k, a, s]) => B.neu(h, k, a, s === null ? undefined : B.t + s),
          [html, klasse, art, sek ?? null]
        ),
      weg: id => page.evaluate(i => B.weg(i), id),
      titel: (h, p, art) => f.teil(`<h1>${h}</h1><p>${p}</p>`, 'titel', art),
      /** Zeigt die Taste, die gerade gedrückt wird. */
      knopf: (taste, was, sek = 0.8) =>
        f.teil(`<kbd>${taste}</kbd>${was}`, 'knopf', 'hart', sek),
      /** Heranfahren an einen Punkt des Spiels (1280 x 720); g = 1 zeigt wieder alles, ms = 0 schneidet. */
      zoom: (g, x = 640, y = 360, ms = 600) =>
        page.evaluate(
          ([g, x, y, d]) => {
            B.zoom = { von: B.t, dauer: d || 1e-6, a: B.ist, b: { g, x, y } };
          },
          [g, x, y, ms / 1000]
        )
    };
    await o.vorbereiten?.(f);
    await drehbuch(f);
    await f.satz();
    const lang = nr / FPS;
    if (fehler.length)
      console.error('FEHLER IM SPIEL:', [...new Set(fehler)].join('\n'));
    if (nur) return;
    ff.stdin.end();
    await new Promise((r, x) =>
      ff.on('close', c => (c ? x(new Error('ffmpeg')) : r()))
    );
    // Spielton: nur die gefilmten Stücke, an den Schnitten kurz geblendet.
    const pcm = await spiel.evaluate(() => window.__k.wav()),
      start = await spiel.evaluate(() => window.__k.tonStart ?? 0),
      ton = new Int16Array(nr * 1600);
    if (pcm) {
      const b = Buffer.from(pcm, 'base64'),
        q = new Int16Array(b.buffer, b.byteOffset, b.length / 2),
        sprung = i =>
          i > 0 &&
          i < nr &&
          Math.abs(bleibt[i] - bleibt[i - 1] - 1 / FPS) > 0.002;
      for (let i = 0; i < nr; i++) {
        const a = Math.round((bleibt[i] - start) * 48000),
          an = sprung(i),
          ab = sprung(i + 1);
        for (let j = 0; j < 800; j++) {
          const g = Math.min(an ? j / 400 : 1, ab ? (800 - j) / 400 : 1);
          if (a + j >= 0)
            for (const c of [0, 1])
              ton[2 * (i * 800 + j) + c] = (q[2 * (a + j) + c] || 0) * g;
        }
      }
    }
    const tonDatei = roh + '.ton',
      musikDatei = roh + '.musik';
    fs.writeFileSync(tonDatei, Buffer.from(ton.buffer));
    await o.musik(f, lang, musikDatei);
    mische({ roh, tonDatei, musikDatei, worte, lang, aus, ...o.laut });
    for (const d of [roh, tonDatei, musikDatei]) fs.rmSync(d);
    console.log(
      `${aus}: ${lang.toFixed(1)} s, ${(fs.statSync(aus).size / 1e6).toFixed(1)} MB`
    );
  } finally {
    schweig();
    await browser.close();
    await haus.zu();
  }
}
