// Where the quick choices stand: on an arc beside the touched part, pictures on one side and colours on the other. Turning the wheel brings
// the next ones in. Pure numbers; fan.js draws them.

/**
 * @param count how many choices, turn: which one is in the middle (may lie between two)
 * @param radius of the arc in pixels, gap: between two choices, room: pixels free above and below the middle
 * @param side 1 right, -1 left
 * @returns [{ x, y, scale, opacity }] from the middle of the part
 */
/** The angle up to which choices are shown. */
const reachOf = ({ radius, gap, room }) => Math.min(1.25, Math.asin(Math.min(1, Math.max(gap, room) / radius)));

export function arc(count, turn, { radius, gap, room, side = 1 }) {
  const step = gap / radius, reach = reachOf({ radius, gap, room }), out = [];
  for (let i = 0; i < count; i++) {
    const a = (i - turn) * step, t = Math.abs(a) / reach, opacity = Math.max(0, Math.min(1, (1.12 - t) * 5));
    out.push({ x: side * radius * Math.cos(a), y: radius * Math.sin(a), scale: 1 - 0.22 * Math.min(1, t) ** 2, opacity });
  }
  return out;
}

/** How far the wheel may turn: when everything fits, it rests in the middle and does not turn. */
export function turnRange(count, { radius, gap, room }) {
  const fit = Math.floor((0.92 * reachOf({ radius, gap, room })) / (gap / radius) * 2) / 2, last = count - 1;
  return 2 * fit >= last ? [last / 2, last / 2] : [fit, last - fit];
}
export const clampTurn = (turn, count, o) => { const [a, b] = turnRange(count, o); return Math.max(a, Math.min(b, turn)); };
