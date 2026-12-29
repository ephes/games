// Builds the public page in site/dist, checks it in Chromium and, with --push,
// puts it on the branch gh-pages. See README.md.
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Games that may be public. `start` lists what has to run after loading. */
const GAMES = [
  {
    name: 'malzeit',
    start: ['', '#kloss', '#garten', '#popcorn', '#kruemel', '#eieruhr']
  }
];
/** Folders that are not built any more and stay as they were published. */
const KEEP = ['platformer'];
const LIVE = 'https://ephes.github.io/games/';
const BRANCH = 'gh-pages';

const site = dirname(fileURLToPath(import.meta.url));
const root = dirname(site);
const dist = join(site, 'dist');
const push = process.argv.includes('--push');

const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    ...opts
  });
const git = (...args) => run('git', args).trim();
const fail = text => {
  console.error(text);
  process.exit(1);
};

git('fetch', '--quiet', 'origin');
const source = git('rev-parse', 'HEAD');
if (push) {
  if (git('status', '--porcelain'))
    fail('There are changes that are not committed.');
  if (source !== git('rev-parse', 'origin/main'))
    fail('HEAD is not origin/main. Push or pull first.');
}
const parent = git('rev-parse', '--verify', `origin/${BRANCH}`);

// Build
rmSync(dist, { recursive: true, force: true });
// Only what is committed or about to be, so no .DS_Store and the like.
for (const file of git('ls-files', 'site/page').split('\n')) {
  cpSync(join(root, file), join(dist, file.slice('site/page/'.length)));
}
cpSync(
  join(root, 'malzeit/assets/fonts/Fraunces.woff2'),
  join(dist, 'Fraunces.woff2')
);
for (const { name } of GAMES) {
  run('npm', ['run', 'build'], {
    cwd: join(root, name),
    stdio: ['ignore', 'ignore', 'inherit']
  });
  cpSync(join(root, name, 'dist'), join(dist, name), { recursive: true });
}
const old = run('git', ['archive', parent, ...KEEP], { encoding: 'buffer' });
execFileSync('tar', ['-x', '-C', dist], { input: old });
writeFileSync(join(dist, '.nojekyll'), '');
writeFileSync(join(dist, 'version.txt'), `${source}\n`);

// Check
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm'
};
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = join(dist, path.replace(/^\/games\//, ''));
  try {
    if (!path.startsWith('/games/')) throw new Error('outside');
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
    const body = readFileSync(file);
    res
      .writeHead(200, {
        'content-type': TYPES[extname(file)] ?? 'application/octet-stream'
      })
      .end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const { chromium } = createRequire(join(root, 'malzeit/package.json'))(
  'playwright'
);
const browser = await chromium.launch();

async function check(base) {
  const wrong = [];
  const visit = async (path, look, width = 1280) => {
    const context = await browser.newContext({
      viewport: { width, height: 800 }
    });
    const page = await context.newPage();
    const at = `${path || 'overview'} (${width})`;
    page.on('pageerror', e => wrong.push(`${at}: ${e.message}`));
    page.on(
      'console',
      m => m.type() === 'error' && wrong.push(`${at}: ${m.text()}`)
    );
    page.on(
      'response',
      r => r.status() >= 400 && wrong.push(`${at}: ${r.status()} ${r.url()}`)
    );
    await page.goto(base + path, { waitUntil: 'networkidle' });
    const result = await page.evaluate(look);
    if (result) wrong.push(`${at}: ${result}`);
    await context.close();
  };
  const links = [];
  const overview = () => {
    if (document.documentElement.scrollWidth > innerWidth)
      return 'wider than the window';
    const image = [...document.images].find(i => !i.naturalWidth);
    return image ? `no picture ${image.src}` : '';
  };
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(base);
  links.push(
    ...(await page.$$eval('main a', all =>
      all.map(a => a.getAttribute('href').replace('./', ''))
    ))
  );
  // Chromium from Playwright cannot play H.264, so only the files are checked.
  const films = await page.$$eval('[data-film]', all =>
    all.map(b => b.dataset.film)
  );
  for (const file of films.flatMap(f => [`films/${f}.mp4`, `films/${f}.jpg`])) {
    const answer = await context.request.head(base + file);
    if (!answer.ok()) wrong.push(`${file}: ${answer.status()}`);
  }
  await context.close();
  const starts = GAMES.flatMap(g => g.start.map(s => `${g.name}/${s}`));
  for (const s of starts)
    if (!links.includes(s)) wrong.push(`overview: no link to ${s}`);
  for (const l of links)
    if (!starts.includes(l))
      wrong.push(`overview: link to ${l}, which is not checked`);
  const drawn = () =>
    document.querySelector('canvas, button') ? '' : 'nothing to play';
  // An unknown name after the # opens the overview of Malzeit! instead.
  const opened = () =>
    document.querySelector('#app.game canvas') ? '' : 'the game did not open';
  await Promise.all([
    ...[320, 390, 768, 1280].map(w => visit('', overview, w)),
    ...starts.map(s => visit(s, s.includes('#') ? opened : drawn, 390)),
    ...KEEP.map(k => visit(`${k}/`, drawn))
  ]);
  return wrong;
}

const wrong = await check(`http://127.0.0.1:${server.address().port}/games/`);
if (wrong.length) fail(wrong.join('\n'));
const bytes = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter(f => f.isFile())
  .reduce((sum, f) => sum + statSync(join(f.parentPath, f.name)).size, 0);
console.log(`site/dist is fine, ${(bytes / 1e6).toFixed(1)} MB.`);

if (push) {
  const temp = mkdtempSync(join(tmpdir(), 'games-site-'));
  const env = { ...process.env, GIT_INDEX_FILE: join(temp, 'index') };
  run('git', [`--work-tree=${dist}`, 'add', '--all', '--force', '.'], {
    env,
    cwd: dist
  });
  const tree = run('git', ['write-tree'], { env }).trim();
  rmSync(temp, { recursive: true });
  const commit = git(
    'commit-tree',
    tree,
    '-p',
    parent,
    '-m',
    `Publish ${source.slice(0, 7)}`
  );
  run('git', ['push', 'origin', `${commit}:refs/heads/${BRANCH}`], {
    stdio: 'inherit'
  });
  console.log('Pushed, waiting for GitHub Pages.');
  const until = Date.now() + 5 * 60_000;
  for (;;) {
    const answer = await fetch(`${LIVE}version.txt?${Date.now()}`).catch(
      () => null
    );
    if (answer?.ok && (await answer.text()).trim() === source) break;
    if (Date.now() > until)
      fail('The page still shows the old version after five minutes.');
    await new Promise(done => setTimeout(done, 5000));
  }
  const live = await check(LIVE);
  if (live.length) fail(live.join('\n'));
  console.log(`Live and checked: ${LIVE}`);
}
await browser.close();
server.close();
