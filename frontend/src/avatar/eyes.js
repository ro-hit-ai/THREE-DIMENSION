// What makes the eyes read as real eyes rather than a picture on a ball. Pure logic and shader text (no DOM), so the numbers can be
// tested without a graphics chip; maleRig.js puts them on the head.
//
// - Both eyes turn in a little towards the viewer (vergence). Parallel eyes look past the person in front of them.
// - The upper lid follows the eye down when the gaze drops, as real lids do.
// - Lids and lashes shade the eyeball: most under the upper lid, a little in the corners and along the lower lid. The lids also
//   hide the room from that part of the wet surface, so its reflection is dimmed there too.
// - With a photo on the face: the photo's own catchlight (the lamp the photo was taken under, frozen in place) is taken out of the
//   iris, so the only highlight is the studio lamp reflected live on the eyeball; the iris gets fine radial fibres and a darker
//   ring at its edge (the limbus), which a soft photo loses first; the cornea over the iris is smoother than the white.

export const EYE_VERGENCE = 0.02; // radians each eye turns inwards: half of 6.5 cm between the eyes, seen from about 1.6 m
const LID_FOLLOW = 1.5, LID_FOLLOW_MAX = 0.15; // blink weight added per radian the eyes look down, and at most

/** The turn of one eye: `gaze` = [yaw, pitch] of both eyes against the head (positive yaw = towards the model's +x, its left;
 * positive pitch = down), `side` = +1 for the left eye (+x), -1 for the right. */
export function eyeAngles([yaw, pitch], side) {
  return [yaw - side * EYE_VERGENCE, pitch];
}

/** How far the upper lids come down with the gaze (added to the blink shape only; it never shows the plain closed lids). */
export function lidFollow(pitch) {
  return Math.min(LID_FOLLOW_MAX, Math.max(0, pitch) * LID_FOLLOW);
}

/** The eyeball's place in the head texture (uv); the same box the shader uses. */
export const EYE_UV = { u0: 0.19, u1: 0.36, v1: 0.17 };
export const inEyeUv = (u, v) => u > EYE_UV.u0 && u < EYE_UV.u1 && v < EYE_UV.v1;

/**
 * Radius of the eyeball around `centre` (the eye bone, in the mesh's own space): the middle distance of the eyeball's vertices within
 * `reach` of it. 0 when there are none (the shading then stays off).
 */
export function eyeballRadius(positions, uvs, centre, reach = 0.03) {
  const d = [];
  for (let i = 0, n = positions.length / 3; i < n; i++) {
    if (!inEyeUv(uvs[i * 2], uvs[i * 2 + 1])) continue;
    const r = Math.hypot(positions[i * 3] - centre[0], positions[i * 3 + 1] - centre[1], positions[i * 3 + 2] - centre[2]);
    if (r < reach) d.push(r);
  }
  if (d.length < 8) return 0;
  d.sort((a, b) => a - b);
  return d[d.length >> 1];
}

/**
 * How much light reaches a point of the eyeball past the lids, 0.45..1. `p` = the point in eyeball radii from its centre
 * (x across, y up, z forward). Measured on the shipped head: the upper lid meets the eye at y = +0.16, the lower at -0.30,
 * the corners at |x| = 0.55 to 0.8. Points that are not on an eyeball (further than 1.3 radii) are left alone.
 */
export function lidShade([x, y, z]) {
  if (Math.hypot(x, y, z) > 1.3) return 1;
  const s = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  return Math.max(0.45, 1 - 0.38 * s(-0.02, 0.17, y) - 0.22 * s(0.35, 0.75, Math.abs(x)) - 0.1 * s(0.17, 0.3, -y));
}

/** The same in GLSL, plus the photo helpers. Needs RELIEF_GLSL (reliefNoise) before it. */
export const EYE_GLSL = /* glsl */`
  float eyeLum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
  float eyeLidShade(vec3 p) {
    if (length(p) > 1.3) return 1.0;
    return max(0.45, 1.0 - 0.38 * smoothstep(-0.02, 0.17, p.y) - 0.22 * smoothstep(0.35, 0.75, abs(p.x)) - 0.1 * smoothstep(0.17, 0.3, -p.y));
  }
  vec3 eyePhotoAt(sampler2D t, vec2 p) { return texture2D(t, vec2(p.x, 1.0 - p.y)).rgb; }
  // The photo's catchlight: a small spot brighter than everything around it, inside the iris. Each of eight points on a ring around it
  // (wider than any catchlight) must be clearly darker; a white of the eye next to the iris has bright neighbours, so it is never touched.
  // The spot takes the colour of the darker half of the ring: the iris it sits on.
  vec3 eyeNoGlint(sampler2D t, vec2 p, vec3 c, float r, float unit) {
    if (r > 0.105) return c;
    float s = 0.04 * unit, darkest = 1.0, brightest = 0.0;
    vec3 k[8];
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982;
      k[i] = eyePhotoAt(t, p + s * vec2(cos(a), sin(a)));
      float l = eyeLum(k[i]);
      darkest = min(darkest, l); brightest = max(brightest, l);
    }
    vec3 sum = vec3(0.0); float w = 0.0;
    for (int i = 0; i < 8; i++) { float wi = 1.0 - smoothstep(darkest, darkest + 0.12, eyeLum(k[i])) + 0.001; sum += k[i] * wi; w += wi; }
    float lc = eyeLum(c);
    float glint = smoothstep(0.05, 0.14, lc - brightest) * smoothstep(0.3, 0.45, lc) * (1.0 - smoothstep(0.085, 0.105, r));
    return mix(c, sum / w, glint);
  }
  // Fine radial fibres between pupil and edge, and the darker ring at the edge. Only the dark of the iris changes, never a white.
  vec3 eyeIris(vec3 c, vec2 q, float r) {
    float iris = 1.0 - smoothstep(0.3, 0.5, eyeLum(c));
    float a = atan(q.y, q.x);
    float fibre = sin(a * 41.0 + 6.0 * reliefNoise(q * 70.0)) * (0.6 + 0.4 * reliefNoise(q * 150.0 + 7.0));
    float band = smoothstep(0.03, 0.045, r) * (1.0 - smoothstep(0.075, 0.09, r));
    c *= 1.0 + 0.08 * fibre * band * iris;
    float limbus = smoothstep(0.07, 0.088, r) * (1.0 - smoothstep(0.1, 0.12, r));
    return c * (1.0 - 0.3 * limbus * iris);
  }`;
