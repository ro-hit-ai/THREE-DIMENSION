// The map of a car ride (docs/WORLD.md): a small one in the corner while driving, and the big one where one picks a place and whether the car drives there by itself.
// Seen from above with +z up; to the driver's left is +x, so x is mirrored. Drawn from roads.js, nothing is loaded.
import { icon } from '../ui/icons.js';
import { GOALS } from './goals.js';
import { ROAD, lengthOf, routeTo } from './roads.js';

const L = ROAD.loop, B = ROAD.bend, SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, o = {}, ...inside) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(o)) e.setAttribute(k, v); e.append(...inside); return e; };
const el = (tag, o = {}, ...inside) => { const e = Object.assign(document.createElement(tag), o); e.append(...inside); return e; };
const upper = (s) => s[0].toUpperCase() + s.slice(1), at = (p) => `${(-p[0]).toFixed(1)},${(-p[1]).toFixed(1)}`;
export const metres = (far) => `${Math.max(5, Math.round(far / 5) * 5)} m`;

/** Whether the car stands before one of the places: on a narrow screen the small map is only a button then, or it would cover the sign (world.css). */
export const standsAt = (car) => Math.abs(car.v) < 0.5 && Object.values(GOALS).some((g) => Math.hypot(g.x - car.x, g.z - car.z) < 9);

function town(size) {
  const way = svg('polyline', { class: 'map-way' }), car = svg('path', { class: 'map-car', d: 'M0 -6 L4.2 5 L0 2.6 L-4.2 5 Z' }), roads = `M0 ${-L}V${L}M${-L} 0H${L}`;
  const loop = () => ({ x: -L, y: -L, width: 2 * L, height: 2 * L, rx: B }), goal = svg('circle', { class: 'map-goal', r: 4 });
  const s = svg('svg', { viewBox: `${-size} ${-size} ${2 * size} ${2 * size}`, 'aria-hidden': 'true' }, svg('circle', { class: 'map-park', cx: -22, cy: -22, r: 13 }), svg('circle', { class: 'map-pond', cx: -22, cy: -22, r: 5.5 }),
    svg('rect', { class: 'map-road', ...loop() }), svg('path', { class: 'map-road', d: roads }), way, goal, car);
  return { s, draw(ride) {
    const c = ride.car, t = ride.target; car.setAttribute('transform', `translate(${at([c.x, c.z]).replace(',', ' ')}) rotate(${((-c.yaw * 180) / Math.PI).toFixed(0)})`);
    goal.setAttribute('cx', -t.x); goal.setAttribute('cy', -t.z); way.setAttribute('points', ride.way().points.map(at).join(' '));
  } };
}

/** @param instead () -> true when the small map does something else than open the big one (a date: evening.js); ride () -> the ride (ride.js) or null; them () -> the other one's name, or '' when one is alone */
export function createMap({ ride, them = () => '', instead = () => false }) {
  const small = town(54), big = town(62), corner = el('button', { type: 'button', className: 'world-minimap', hidden: true }, small.s, el('span', { textContent: 'Map' }), icon('map')); corner.setAttribute('aria-label', 'Map: choose where to go');
  const says = el('p', { className: 'map-says' }), acts = el('div', { className: 'world-row' }), close = el('button', { type: 'button', textContent: 'Close' });
  const pins = Object.entries(GOALS).map(([k, g]) => { const b = el('button', { type: 'button', className: 'map-pin' }, icon(g.sign), el('span', { textContent: upper(g.name.replace(/^the /, '')) })); b.style.left = `${50 - (g.at[0] * 0.82 * 50) / 62}%`; b.style.top = `${50 - (g.at[1] * 0.82 * 50) / 62}%`; b.addEventListener('click', () => { picked = k; draw(); }); return [k, b]; });
  const box = el('div', { className: 'world-map', hidden: true }, el('div', { className: 'world-head' }, el('h2', { textContent: 'Where to?' }), close), el('div', { className: 'map-town' }, big.s, ...pins.map(([, b]) => b)), says, acts);
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Map: where to?');
  let picked = null, wait = 0, key = '';
  const act = (text, what, main) => { const b = el('button', { type: 'button', textContent: text, className: main ? 'primary' : '' }); b.addEventListener('click', () => { what(); show(false); }); return b; };
  function show(on) { box.hidden = !on; corner.setAttribute('aria-expanded', String(on)); if (on) { picked = ride()?.goal ?? null; key = ''; draw(); (picked ? pins.find(([k]) => k === picked)[1] : pins[0][1]).focus({ preventScroll: true }); } }
  function draw() {
    const r = ride(); if (!r || box.hidden) return;
    for (const [k, b] of pins) b.setAttribute('aria-pressed', String(k === picked));
    const now = `${picked} ${r.driving} ${them()}`; if (now === key) return; key = now;
    const g = GOALS[picked]; says.textContent = g ? `${upper(g.name)}, ${metres(lengthOf(routeTo(r.car, [g.x, g.z])))} from here.` : r.driving ? 'Touch a place, or let the car show you the town.' : `Touch a place. ${them()} is driving and is asked.`;
    acts.replaceChildren(...(!r.driving ? (g ? [act(`Ask ${them()}`, () => r.head(picked), true)] : []) : g ? [act('I’ll drive', () => r.head(picked)), act('Take us there', () => r.head(picked, true), true)] : [act('Show me round', () => r.head(null, true), true)]));
  }
  corner.addEventListener('click', () => { if (!instead()) show(box.hidden); }); close.addEventListener('click', () => show(false));
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); show(false); corner.focus(); } });
  return {
    corner, box, open: () => show(true), close: () => { if (!box.hidden) show(false); },
    /** Every frame; on: the ride is seen. */
    tick(dt, on) { corner.hidden = !on; if (!on) { this.close(); return; } if ((wait -= dt) > 0) return; wait = 0.15; const r = ride(); small.draw(r); corner.classList.toggle('folded', standsAt(r.car)); if (!box.hidden) { big.draw(r); draw(); } },
  };
}
