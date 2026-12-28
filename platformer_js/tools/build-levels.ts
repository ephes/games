import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeProject } from './ldtk-write.ts';
import { parseText } from './text.ts';

const root = join(import.meta.dirname, '..');
const dir = join(root, 'levels-src');
const levels = readdirSync(dir)
  .filter(f => f.endsWith('.txt'))
  .sort()
  .map(f => parseText(readFileSync(join(dir, f), 'utf8')));
writeFileSync(join(root, 'assets/levels/world.ldtk'), writeProject(levels));
for (const l of levels) console.log(l.id, `${l.w}x${l.h}`, l.entities.length);
