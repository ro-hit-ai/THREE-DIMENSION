/** What a hangout's panel lies over in a picture (both as left, top, right, bottom, width), in pixels: beside the avatars (left, right) or right across below them (bottom). In the middle, as on a computer, it is in nobody's way. */
export function taken(panel, picture) {
  const none = { left: 0, right: 0, bottom: 0 };
  if (!panel.width || !picture.width) return none;
  if (panel.width > 0.8 * picture.width) return { ...none, bottom: Math.round(picture.bottom - panel.top) };
  const mid = panel.left + panel.width / 2 - picture.left - picture.width / 2;
  if (Math.abs(mid) < 0.15 * picture.width) return none;
  return mid > 0 ? { ...none, right: Math.round(picture.right - panel.left) } : { ...none, left: Math.round(panel.right - picture.left) };
}
