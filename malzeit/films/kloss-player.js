// Spielt wie ein aufmerksames Kind; wird vor jedem Bild gerufen, gibt eine Taste zurück. o: denk (s bis zur Antwort), kannen (Riese zielt)
window.botZug = (o = {}) => {
  const r = kloss.run();
  if (!r || r.over || r.lesson > 0) return null;
  const im = k =>
    r.items.filter(i => i.kind === k && !i.gone && (!r.gate || i.z < r.gate.z));
  const nach = l => {
    if (l === r.lane || Math.abs(r.time - (window.botZeit ?? -9)) < 0.17)
      return null;
    window.botZeit = r.time;
    return l > r.lane ? 'ArrowRight' : 'ArrowLeft';
  };
  if (r.giant) {
    const p = im('pot').filter(i => i.z > r.dist + 1)[0];
    return p && o.kannen !== false ? nach(p.lane) : null;
  }
  const nah = r.items.filter(
    i =>
      !i.gone &&
      /^(block|low|high|apple)$/.test(i.kind) &&
      i.z > r.dist &&
      i.z < Math.min(r.gate?.z ?? 1e9, r.dist + r.speed * 0.95)
  );
  const k = im('cake').filter(
      i => i.z + i.len > r.dist && i.z < r.dist + r.speed * 1.5
    ),
    brett = k.find(i => i.ramp);
  if (brett && r.dist < brett.z + 1) return nach(brett.lane);
  if (r.y > 1 && r.floor > 1) return null;
  const pud = im('jelly').find(
    i => i.z > r.dist && i.z < r.dist + r.speed * 1.1
  );
  if (pud) return nach(pud.lane);
  const keks = im('keks')
    .filter(
      i =>
        i.z < r.dist + (r.lake ? -0.5 : r.speed * 0.8) && i.z + i.len > r.dist
    )
    .at(r.lake ? -1 : 0);
  if (keks) return nach(keks.lane);
  if (nah.length) {
    const z = Math.min(...nah.map(i => i.z)),
      da = l => nah.find(i => i.z === z && i.lane === l),
      s = (z - r.dist) / r.speed;
    const frei = [-1, 0, 1]
        .filter(l => !/block|apple/.test(da(l)?.kind))
        .sort((a, b) => Math.abs(a - r.lane) - Math.abs(b - r.lane)),
      d = da(r.lane)?.kind;
    if (!frei.length) return s < 0.5 && r.y === r.floor ? 'ArrowUp' : null;
    if (/block|apple/.test(d)) return nach(frei[0]);
    if (d === 'low' && s < 0.28 && r.y === r.floor) return 'ArrowUp';
    if (d === 'high' && s < 0.28 && !r.flat) return 'ArrowDown';
    return null;
  }
  const h = im('heart').find(i => i.z > r.dist && i.z < r.dist + r.speed * 1.6);
  if (h) return nach(h.lane);
  if (r.gate && r.time - r.gate.since > (o.denk ?? 1.6))
    return nach(r.gate.answers.indexOf(r.gate.task.result) - 1);
  return null;
};
