// Colour cast: the backend finds how far the whites of the eyes are from white (per-channel linear-light gains at full strength, chosen so the
// skin never gets lighter). The share applied is the "Colour cast" slider: gains ** share. Pure maths, no DOM, no three.js.

const HEX = /^#[0-9a-f]{6}$/i;
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toSrgb = (v) => { const c = Math.min(1, Math.max(0, v)); return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055; };

/** True for a usable gains array: three finite positive numbers. */
export const validGains = (g) => Array.isArray(g) && g.length === 3 && g.every((v) => Number.isFinite(v) && v > 0.05 && v < 20);

/** The gains at a share of the correction (0 = none, 1 = all). Never lighter for the skin the backend checked, whatever the share. */
export function gainsAt(gains, share) {
  if (!validGains(gains)) return [1, 1, 1];
  const s = Math.min(1, Math.max(0, Number.isFinite(share) ? share : 0));
  return gains.map((g) => g ** s);
}

/** A hex colour with its linear RGB multiplied by `gains` (already at the wanted share). */
export function tintHex(hex, gains) {
  if (!HEX.test(hex ?? '') || !validGains(gains)) return hex;
  const rgb = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
  return `#${rgb.map((v, i) => Math.round(toSrgb(v * gains[i]) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** The skin colour before the correction -> after it, at a share. */
export const castSkin = (skinBefore, gains, share) => tintHex(skinBefore, gainsAt(gains, share));
