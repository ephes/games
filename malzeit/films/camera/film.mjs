import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { film } from './camera.mjs';
const HALT = 'Startbild fertig',
  an = !!process.env.STARTBILD;
let ziel;
/** Dreht den Film; mit STARTBILD=1 entsteht nur das Startbild: das Spiel über die ganze Höhe, ohne Textstreifen. */
export async function webfilm(o, drehbuch) {
  ziel = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    '../out',
    o.spiel + '.png'
  );
  if (an) process.argv.push('--bilder', '99999');
  try {
    await film(o, drehbuch);
    if (an) throw new Error('Drehbuch ohne Startbild');
  } catch (e) {
    if (e.message !== HALT) throw e;
    console.log(HALT);
  }
}
/** Hier entsteht das Startbild. Im normalen Lauf passiert nichts. vorher: letzte Handgriffe, z. B. ein Teil darüberlegen. */
export async function startbild(f, vorher) {
  if (!an) return;
  await f.page.evaluate(() => {
    document.getElementById('text').style.display = 'none';
    document.getElementById('rahmen').style.height = '768px';
    const e = document.querySelector('iframe');
    e.height = 768 / B.mass;
  });
  await vorher?.();
  await f.page.evaluate(() => {
    for (const x of document.querySelectorAll('.finger')) x.remove();
  });
  // Das Spiel merkt die neue Größe erst in echter Zeit; seine eigene Uhr bleibt dabei fast stehen.
  for (let i = 0; i < 6; i++) {
    await f.js(() => window.__k.schritt(0.02));
    await new Promise(r => setTimeout(r, 120));
  }
  const cdp = await f.page.context().newCDPSession(f.page);
  fs.writeFileSync(
    ziel,
    Buffer.from(
      (await cdp.send('Page.captureScreenshot', { format: 'png' })).data,
      'base64'
    )
  );
  throw new Error(HALT);
}
