import type { Theme } from '../sim/types.ts';

export interface Palette {
  sky: [number, string][];
  /** Colour of unlit surroundings, multiplied over the picture. */
  ambient: string;
  /** Parallax layers from far to near. */
  layers: string[];
  haze: string;
  /** Terrain: deep inside, body, rim, plants. */
  deep: string;
  body: string;
  rim: string;
  plant: string;
  plant2: string;
  brick: string;
  mortar: string;
  wood: string;
}

export const PALETTES: Record<Theme, Palette> = {
  dusk: {
    sky: [
      [0, '#20275f'],
      [0.35, '#5d3f8c'],
      [0.62, '#c95f86'],
      [0.8, '#ff9d73'],
      [1, '#ffd08a']
    ],
    ambient: '#b3a9dc',
    layers: ['#8a5590', '#5f427f', '#41336b', '#2d2857'],
    haze: 'rgba(255,170,130,0.16)',
    deep: '#1d1a3d',
    body: '#4a3f73',
    rim: '#8d78b0',
    plant: '#5fa67e',
    plant2: '#a8d58a',
    brick: '#8a6a78',
    mortar: '#54405c',
    wood: '#a9774f'
  },
  woods: {
    sky: [
      [0, '#0c1836'],
      [0.5, '#1c3f5e'],
      [1, '#4f8a86']
    ],
    ambient: '#84a4bf',
    layers: ['#2f6673', '#23505f', '#183a4b', '#102838'],
    haze: 'rgba(150,230,210,0.10)',
    deep: '#0d1b28',
    body: '#2f4a52',
    rim: '#5b8580',
    plant: '#4f9a62',
    plant2: '#9ad070',
    brick: '#66747a',
    mortar: '#36464c',
    wood: '#8a6748'
  },
  cave: {
    sky: [
      [0, '#0d0a22'],
      [0.6, '#1e1746'],
      [1, '#33235f']
    ],
    ambient: '#7472b4',
    layers: ['#33296a', '#292058', '#1e1845', '#151133'],
    haze: 'rgba(120,110,255,0.08)',
    deep: '#0d0a1e',
    body: '#3d3866',
    rim: '#7a72b8',
    plant: '#3f8fa0',
    plant2: '#74e0d8',
    brick: '#5c5688',
    mortar: '#322d55',
    wood: '#7a5f6a'
  },
  storm: {
    sky: [
      [0, '#0c1424'],
      [0.45, '#22384e'],
      [0.8, '#4d6a78'],
      [1, '#7f9a9a']
    ],
    ambient: '#8ca4bd',
    layers: ['#3f5b6b', '#30495a', '#223748', '#172737'],
    haze: 'rgba(190,220,230,0.09)',
    deep: '#101a26',
    body: '#43505e',
    rim: '#8c9cab',
    plant: '#6c8f6a',
    plant2: '#b3c47c',
    brick: '#7c6f72',
    mortar: '#46424c',
    wood: '#8c6b50'
  },
  tower: {
    sky: [
      [0, '#1b1530'],
      [1, '#33244a']
    ],
    ambient: '#9284bc',
    layers: ['#3d2f58', '#34284d', '#2a2041', '#201833'],
    haze: 'rgba(255,190,120,0.05)',
    deep: '#17112a',
    body: '#54436c',
    rim: '#9c82ac',
    plant: '#77689a',
    plant2: '#b09ac0',
    brick: '#7d5f74',
    mortar: '#433350',
    wood: '#a57a4e'
  },
  lantern: {
    sky: [
      [0, '#070b22'],
      [0.6, '#17235a'],
      [1, '#3e4a8c']
    ],
    ambient: '#8888c4',
    layers: ['#26336f', '#1d2859', '#161f47', '#101736'],
    haze: 'rgba(160,180,255,0.07)',
    deep: '#120f28',
    body: '#4d4470',
    rim: '#b094b8',
    plant: '#77689a',
    plant2: '#b09ac0',
    brick: '#8a6b74',
    mortar: '#4a3850',
    wood: '#b08550'
  }
};
