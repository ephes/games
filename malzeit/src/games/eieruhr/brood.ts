/**
 * What hatches: every right answer is a chick, and with every tenth chick the
 * big speckled egg opens as well. The order is fixed, so nothing depends on
 * luck, and unfinished tens wait for the next round.
 */

export const TEN = 10;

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

/** How many big eggs have opened after so many chicks. */
export const friendsOf = (chicks: number): number => Math.floor(chicks / TEN);

/** How many chicks are missing until the next big egg opens, 1 to 10. */
export const missing = (chicks: number): number => TEN - (chicks % TEN);

export interface Friend {
  kind: number;
  /** Once all kinds are there, they come again, dressed up. */
  hat: boolean;
}
/** Who sits in the big egg number `n`, counted from 0. */
export const friend = (n: number): Friend => ({
  kind: n % KINDS.length,
  hat: n >= KINDS.length
});
export const nameOf = (n: number): string => {
  const f = friend(n);
  return KINDS[f.kind]! + (f.hat ? ' mit Hut' : '');
};
