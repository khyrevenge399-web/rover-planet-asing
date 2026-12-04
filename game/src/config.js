// Tuning numbers, colours and the six survey sites of "Rover Planet Asing" in one place.
// The playfield is a fixed 1280x480 logical area (the screenshot size); the renderer scales
// it to the window, so no rule below depends on the screen size. The world is 3840 wide and
// the camera follows the rover across it.
export const FIELD = { width: 1280, height: 480 };
export const WORLD_WIDTH = 3840;
export const STEP = 1 / 60;

export const ROVER = {
  width: 64,
  height: 26,
  accel: 900,
  maxSpeed: 260,
  friction: 620,
  scanRange: 110,
  collectRange: 110,
};

export const ENERGY = {
  max: 100,
  driveDrain: 0.7, // per second while moving
  scanDrain: 2.2, // per second while scanning
  idleDrain: 0.12, // per second, systems ticking over
  landerRecharge: 18, // per second while parked at the lander
  rockHit: 4, // lost when ramming a rock at speed
};

export const MISSION = {
  sitesToWin: 6,
  samplesToWin: 30,
  scanSeconds: 1.6,
  samplesPerSite: 6,
};

/** The six sites worth reaching, west to east. `resource` is what its samples are worth. */
export const SITES = [
  { x: 420, name: 'Kawah Kaca', kind: 'crater', resource: 'mineral', color: '#7fd4ff', blurb: 'Kaca vulkanik berkilau di dasar kawah.' },
  { x: 1020, name: 'Ladang Kristal', kind: 'crystal', resource: 'kristal', color: '#c58cff', blurb: 'Kristal ungu tumbuh seperti pohon kaca.' },
  { x: 1650, name: 'Reruntuhan Kuno', kind: 'ruins', resource: 'data', color: '#ffd166', blurb: 'Pilar asing berukir simbol yang tak dikenal.' },
  { x: 2280, name: 'Danau Beku', kind: 'lake', resource: 'mineral', color: '#9be7ff', blurb: 'Es biru menyimpan gelembung gas purba.' },
  { x: 2910, name: 'Hutan Jamur', kind: 'fungus', resource: 'kristal', color: '#8dff9e', blurb: 'Jamur raksasa berpendar dalam gelap.' },
  { x: 3520, name: 'Puncak Magnetik', kind: 'peak', resource: 'data', color: '#ff9d76', blurb: 'Batu mengambang, kompas berputar liar.' },
];

export const RESOURCE_LABEL = { mineral: 'Mineral', kristal: 'Kristal', data: 'Data' };
export const RESOURCE_POINTS = { mineral: 10, kristal: 15, data: 20 };

export const PALETTE = {
  backdrop: '#070b1a',
  skyTop: '#0a1030',
  skyBottom: '#2a1e4f',
  planet: '#c96f4a',
  planetRing: '#e8c07a',
  moon: '#dfe6f2',
  mountainsFar: '#241d4d',
  mountainsNear: '#1a1438',
  groundTop: '#6b4a2f',
  ground: '#4a3220',
  groundDark: '#33241a',
  rock: '#8a7a6a',
  roverBody: '#e8b13c',
  roverDark: '#8a6420',
  roverGlass: '#9be7ff',
  lander: '#cfd6e4',
  text: '#f2f0e6',
  muted: '#a9a8c2',
  panel: 'rgba(10, 14, 34, 0.88)',
  panelEdge: '#4a4a72',
  energy: '#7dff8a',
  energyLow: '#ff5d5d',
  scan: '#7fd4ff',
  log: '#c9c8e0',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'rover-planet-asing.best';
