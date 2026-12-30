// The older one (docs/FUTURE_SELF.md): one's own avatar, the same face, skin, body and clothes, with grey hair and a little less tall. No DOM, no three.js.
const GREY = [188, 186, 182]; // the colour hair goes to
const rgb = (hex) => { const m = /^#?([\da-f]{6})$/i.exec(String(hex ?? '')); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; };
const hex = (c) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;

/** The spec of oneself, years on: hair that is most of the way to grey, a back that is a little bent. years: how many on (0..120). */
export function olderSpec(spec, years = 60) {
  const k = Math.max(0, Math.min(1, years / 70)), out = { ...spec }, hair = rgb(spec?.hair_color);
  if (hair) out.hair_color = hex(hair.map((v, i) => v + (GREY[i] - v) * (0.35 + 0.55 * k)));
  if (Number.isFinite(spec?.height)) out.height = +(spec.height * (1 - 0.025 * k)).toFixed(3);
  return out;
}
/** The same kind of key for the same spec: an older one is only built again when one has changed. */
export const olderKey = (kind, spec, look) => JSON.stringify([kind, spec, look ?? null]);
