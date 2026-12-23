// Where the two avatars stand in a conversation, and where each one looks. Pure maths on plain arrays (no three.js), so it can be tested.
// Both stand beside each other facing the camera, turned toward each other. The listener turns the head to the speaker; the speaker
// looks at the listener a little less, as people do when they talk to someone with others watching. Neither turns all the way: the
// faces stay three-quarter to the camera instead of in profile (the eyes make up some of the rest).

export const PAIR = {
  gap: 0.42, // metres from the middle of the stage to each one
  turn: 0.5, // radians each body is turned toward the other
};
export const LOOK = {
  listener: 0.75, // share of the way to the speaker that the listener's head turns
  speaker: 0.45, // the same for the speaker, toward the listener
  maxYaw: 0.85, maxPitch: 0.3, // radians, the most the head (with neck and spine) turns
  nod: 0.07, // radians: the small nod of the listener now and then
};

/** The man stands on the left as seen from the camera, the woman on the right. */
export function placeFor(who) {
  const side = who === 'male' ? -1 : 1;
  return { x: side * PAIR.gap, z: 0, yaw: -side * PAIR.turn };
}

/**
 * How far an avatar has to turn its head to look from `from` to `to` (world positions [x, y, z] of the two heads), when its body is
 * turned by `bodyYaw` (radians around the vertical, three.js direction: + turns the front toward +x).
 * @returns [yaw, pitch] in the avatar's own frame; + yaw toward its +x side, + pitch down (the joints' directions).
 */
export function lookAngles(from, bodyYaw, to) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
  const c = Math.cos(bodyYaw), s = Math.sin(bodyYaw);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return [Math.atan2(lx, lz), -Math.atan2(dy, Math.hypot(lx, lz))];
}

const clamp = (v, m) => Math.max(-m, Math.min(m, v));

/** The look to give an avatar: the share of the full turn for its part (speaker or listener), within the limits. */
export function attention(full, role) {
  const k = role === 'speaker' ? LOOK.speaker : LOOK.listener;
  const yaw = clamp(full[0] * k, LOOK.maxYaw), pitch = clamp(full[1] * k, LOOK.maxPitch);
  return { yaw, pitch, eyes: [full[0] - yaw, full[1] - pitch] }; // the eyes make up what the head does not turn (the avatar keeps them within their own limits)
}

/** A listener's nod: 0 most of the time, a soft dip of `LOOK.nod` lasting 0.8 s starting at `at` seconds into the line. */
export function nodAt(t, at) {
  const x = (t - at) / 0.8;
  return x <= 0 || x >= 1 ? 0 : LOOK.nod * Math.sin(Math.PI * x) ** 2;
}

/** When the listener nods during a line of `duration` seconds: after the first clause, never in the first second; none in short lines. */
export function nodTimes(duration, beats = []) {
  if (!(duration > 2.2)) return [];
  const later = beats.map((b) => b.t).filter((t) => t > 1 && t < duration - 0.6);
  return [later[0] ?? duration * 0.55];
}
