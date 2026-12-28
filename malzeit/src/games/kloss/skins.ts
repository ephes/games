/** The dumplings to choose from. Peas pay for them. */
export interface Skin {
  id: string;
  name: string;
  price: number;
  light: string;
  mid: string;
  dark: string;
  /** Specks in the dough. */
  specks: string[];
  hat:
    | 'petersilie'
    | 'butter'
    | 'speck'
    | 'pflaume'
    | 'mohn'
    | 'krone'
    | 'chili'
    | 'schleife';
}

export const SKINS: Skin[] = [
  {
    id: 'kartoffel',
    name: 'Kartoffelkloß',
    price: 0,
    light: '#fff6d2',
    mid: '#f3d88c',
    dark: '#c99b45',
    specks: ['#e2b95d', '#7d9a3f'],
    hat: 'petersilie'
  },
  {
    id: 'semmel',
    name: 'Semmelknödel',
    price: 60,
    light: '#ffe9c4',
    mid: '#e0ae6c',
    dark: '#a86f34',
    specks: ['#b9793b', '#fff0d0', '#6f8f3a'],
    hat: 'butter'
  },
  {
    id: 'spinat',
    name: 'Spinatknödel',
    price: 140,
    light: '#d9eeb0',
    mid: '#8dba5a',
    dark: '#4d7a34',
    specks: ['#3f6b2c', '#f0f6cf'],
    hat: 'speck'
  },
  {
    id: 'germ',
    name: 'Germknödel',
    price: 240,
    light: '#ffffff',
    mid: '#f3e7d8',
    dark: '#c3a98d',
    specks: ['#3a3346', '#3a3346', '#5a5068'],
    hat: 'mohn'
  },
  {
    id: 'zwetschge',
    name: 'Zwetschgenknödel',
    price: 360,
    light: '#f7dcea',
    mid: '#c98bb3',
    dark: '#7c3f74',
    specks: ['#5b2a63', '#ffe9b8'],
    hat: 'pflaume'
  },
  {
    id: 'rote-bete',
    name: 'Rote-Bete-Knödel',
    price: 500,
    light: '#ffc2cf',
    mid: '#dc4a72',
    dark: '#8c1d45',
    specks: ['#fff0d8', '#7a1238'],
    hat: 'schleife'
  },
  {
    id: 'feuer',
    name: 'Feuerkloß',
    price: 700,
    light: '#ffe08a',
    mid: '#f47a32',
    dark: '#b32d1a',
    specks: ['#d8301c', '#ffe9a0'],
    hat: 'chili'
  },
  {
    id: 'gold',
    name: 'Goldkloß',
    price: 1000,
    light: '#fffbd6',
    mid: '#ffcf3f',
    dark: '#b97a12',
    specks: ['#ffffff', '#ffefa0'],
    hat: 'krone'
  }
];
export const skinOf = (id: string): Skin =>
  SKINS.find(s => s.id === id) ?? SKINS[0]!;
