/** Recorded key presses: "keys*ticks" pairs, base 36, joined by dots. */
export function packRoute(keys: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < keys.length; ) {
    let n = 1;
    while (keys[i + n] === keys[i]) n++;
    out.push(`${keys[i]!.toString(36)}*${n.toString(36)}`);
    i += n;
  }
  return out.join('.');
}
export function unpackRoute(s: string): number[] {
  return s
    .split('.')
    .filter(Boolean)
    .flatMap(p => {
      const [k, n] = p.split('*') as [string, string];
      return new Array<number>(parseInt(n, 36)).fill(parseInt(k, 36));
    });
}
