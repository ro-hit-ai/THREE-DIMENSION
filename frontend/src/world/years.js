// The World at night in other years (docs/WORLD.md): the same square and streets under the street lights of 2026, 2010, 1990, 1950 and 1934,
// each with a few lines about what a night out was like then. Our own words. Only the one who picks a year sees it; the others keep theirs.
// Data only (no DOM, no three.js): yearsLook.js puts the lamps' light on the place, world.css the picture's colour (body[data-year]).

/**
 * lamp: the colour of the light, or two that alternate from lamp to lamp; glare: how big the bright patch round a lamp is (metres) and how strong;
 * star: hard rays round it, as a bright white lamp makes in the eye; flicker: how much a flame wavers; pool: the light on the road;
 * neon: whether lit signs stand over the shops; fog: the haze far off; tint: how much of the lamp's colour the other small lights take.
 */
export const YEARS = Object.freeze([
  Object.freeze({ id: '2026', title: 'White light', lamp: ['#f2f6ff'], glare: [4.6, 2.2], star: true, flicker: 0, pool: '#c8d4ea', neon: true, fog: '#39435a', tint: 0.75,
    story: 'The new lamps are white, bright, and use a fraction of the power. Up close they glare: lamps and headlights come at you as hard white stars, and the dark between them looks darker still. You see everything, except what stands right beside the light.' }),
  Object.freeze({ id: '2010', title: 'Sodium orange', lamp: ['#ff9a3a'], glare: [2.6, 1.1], star: false, flicker: 0, pool: '#c4681e', neon: true, fog: '#6a4632', tint: 0.85,
    story: 'Most streets glowed orange. The sodium lamps gave one warm colour to everything: the road, the trees, the faces in the car. A red car and a brown one looked the same, but the night felt soft, and nothing hurt your eyes.' }),
  Object.freeze({ id: '1990', title: 'Two kinds of lamp', lamp: ['#ff9038', '#7df0c4'], glare: [3.2, 1.5], star: false, flicker: 0, pool: '#8a6a44', neon: true, fog: '#3d3a3a', tint: 0.6,
    story: 'Some lamps were the new orange ones, some the older bluish green kind, so a street changed colour as you went along it. There were fewer of them, and fewer cars. Between two lamps it was properly dark, and headlights were often the brightest thing in sight.' }),
  Object.freeze({ id: '1950', title: 'Bulbs under shades', lamp: ['#ffcf86'], glare: [1.8, 0.75], star: false, flicker: 0.04, pool: '#7a5a34', neon: true, fog: '#463c32', tint: 0.8,
    story: 'Streets were lit by plain bulbs under metal shades: yellow, dim, a round pool of light under each pole. A few shops had neon in the window; most went dark when they closed. Walking home meant going from one small island of light to the next.' }),
  Object.freeze({ id: '1934', title: 'Gas light', lamp: ['#f1e6a6'], glare: [1.5, 0.7], star: false, flicker: 0.16, pool: '#5e5236', neon: false, fog: '#383428', tint: 0.9,
    story: 'In many towns the lamps still burned gas. At dusk someone came round with a long pole to light each one, and again at dawn to put it out. The light was soft and greenish, and it wavered. On a night with a full moon, the moon did more than the lamps.' }),
]);
export const YEAR_IDS = YEARS.map((y) => y.id);
const KEY = 'worldYear';

/** The year this browser last chose, or null: the World as it is. */
export function keptYear(storage) { try { const v = storage.getItem(KEY); return YEAR_IDS.includes(v) ? v : null; } catch { return null; } }
/** Keeps a year (null: none). */
export function keepYear(storage, id) { try { if (YEAR_IDS.includes(id)) storage.setItem(KEY, id); else storage.removeItem(KEY); } catch { /* a private window: not kept */ } }
export const yearOf = (id) => YEARS.find((y) => y.id === id) ?? null;
/** The colour of lamp `i`: years with two kinds of lamp alternate them. */
export const lampColour = (year, i) => year.lamp[i % year.lamp.length];
