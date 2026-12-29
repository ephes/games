/**
 * What hatches: every right answer is a chick, and with every tenth chick the
 * big speckled egg opens as well. The first egg needs only five, so that
 * nobody waits long to see how it goes. The order is fixed, so nothing depends
 * on luck, and unfinished eggs wait for the next round.
 */

const TEN = 10;
const FIRST = 5;

/** Each kind with the words for it, first plain, later dressed up. */
export const KINDS = [
  'Ein Pinguin',
  'Ein Krokodil',
  'Eine Eule',
  'Eine Schildkröte',
  'Ein Flamingo',
  'Eine Schlange',
  'Ein Papagei',
  'Ein Schnabeltier',
  'Ein Pfau',
  'Ein Strauß',
  'Ein Dino',
  'Ein Drache'
];
export const OUTFITS = ['', ' mit Hut', ' mit Brille', ' mit Krone'];
/** The timer is painted anew when all twelve are there. */
export const PAINTS = ['rot', 'grün', 'blau', 'golden'];

/** How many big eggs have opened after so many chicks. */
export const friendsOf = (chicks: number): number =>
  chicks < FIRST ? 0 : 1 + Math.floor((chicks - FIRST) / TEN);

/** How many chicks there are when the big egg number `n` rolls in. */
export const startOf = (n: number): number =>
  n === 0 ? 0 : FIRST + (n - 1) * TEN;

/** How many chicks the big egg number `n` needs. */
export const sizeOf = (n: number): number => startOf(n + 1) - startOf(n);

/** How many chicks are missing until the next big egg opens. */
export const missing = (chicks: number): number =>
  startOf(friendsOf(chicks) + 1) - chicks;

/** How far the present big egg is broken, 0 to 9. */
export const cracksOf = (chicks: number): number => {
  const n = friendsOf(chicks);
  return Math.floor(((chicks - startOf(n)) / sizeOf(n)) * 10);
};

/** Complete dozens so far, as long as there is a paint for them. */
export const dozens = (friends: number): number =>
  Math.min(PAINTS.length - 1, Math.floor(friends / KINDS.length));

export interface Friend {
  kind: number;
  /** Number of the outfit; the last one is kept for good. */
  outfit: number;
}
/** Who sits in the big egg number `n`, counted from 0. */
export const friend = (n: number): Friend => ({
  kind: n % KINDS.length,
  outfit: Math.min(OUTFITS.length - 1, Math.floor(n / KINDS.length))
});
export const nameOf = (n: number): string => {
  const f = friend(n);
  return KINDS[f.kind]! + OUTFITS[f.outfit]!;
};
