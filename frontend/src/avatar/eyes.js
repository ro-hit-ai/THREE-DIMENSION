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

export const IRIS_RADIUS = 0.085; // of an iris, in distances between the eyes, when the photo does not show its edge (12 mm irises, 65 to 70 mm apart)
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

const LID_LOW = 0.29; // the lower lid meets the eyeball this far below its middle, in eyeball radii
/**
 * How far below the middle of the photo's iris (in eye distances) the photo is looked up for the middle of the eyeball, so that the iris
 * ends at the lower lid, as it does in a relaxed eye, instead of running on over the skin below it. `iris` = the radius of the iris as
 * shown, `ball` = the radius of the eyeball, both in eye distances.
 */
export function irisLift(iris, ball) {
  return Math.max(0, Math.min(0.04, iris - LID_LOW * ball));
}

const IRIS_ON_BALL = 0.32; // radius of an iris in eyeball radii
const CORNEA = 1.6; // how much steeper the surface over the iris is than the ball around it (0 = a plain ball)

/**
 * The direction the wet surface faces at a point of the eyeball (rest pose, not yet of length 1). The cornea bulges out over the iris, so
 * it turns away faster than the ball: that brings the reflection of the lamp down from under the upper lid onto the iris, where real eyes
 * have it. `p` = the point in eyeball radii, `o` = its place from the centre of the iris as a share of the iris radius (x across, y up).
 */
export function corneaNormal([x, y, z], [ox, oy]) {
  const t = Math.max(0, Math.min(1, (Math.hypot(ox, oy) - 0.85) / 0.4)), k = CORNEA * IRIS_ON_BALL * (1 - t * t * (3 - 2 * t));
  return [x + k * ox, y + k * oy, z];
}

/** The same in GLSL, plus the photo helpers. Needs RELIEF_GLSL (reliefNoise) before it. */
export const EYE_GLSL = /* glsl */`
  float eyeLum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
  float eyeLidShade(vec3 p) {
    if (length(p) > 1.3) return 1.0;
    return max(0.45, 1.0 - 0.38 * smoothstep(-0.02, 0.17, p.y) - 0.22 * smoothstep(0.35, 0.75, abs(p.x)) - 0.1 * smoothstep(0.17, 0.3, -p.y));
  }
  // The margin of the lids: a narrow ledge against the eyeball that faces the lamp. Moist and pink below, in the shade of the lashes above.
  float eyeRim(vec3 p) { float l = length(p); return p.z > 0.3 ? smoothstep(0.7, 0.85, l) * (1.0 - smoothstep(1.03, 1.12, l)) : 0.0; }
  // One highlight: the lamp stands out, the weaker lamps and the room only give the surface a faint sheen. spec = what is reflected,
  // edge = how much a surface seen this flat reflects, r = place on the iris (1 at its edge): on the white there is no second highlight.
  // The lamp of studio.js arrives here at about 2.9, the next one at 1.0, the room at 0.25 (with stage.js's environmentIntensity).
  float eyeSheen(float spec, float edge, float r) { return mix(0.35, 4.0, smoothstep(0.7, 2.9, spec / edge) * (1.0 - smoothstep(0.75, 1.05, r))); }
  vec3 eyeCornea(vec3 p, vec2 o) { return vec3(p.xy + ${(CORNEA * IRIS_ON_BALL).toFixed(3)} * (1.0 - smoothstep(0.85, 1.25, length(o))) * o, p.z); }
  vec3 eyePhotoAt(sampler2D t, vec2 p) { return texture2D(t, vec2(p.x, 1.0 - p.y)).rgb; }
  // The photo's catchlight, of any size: brighter than the iris is at the same distance from its centre. An iris is the same all the way
  // round, so the colour is taken from the sides and below, where neither lamps nor lashes sit (y down). q: from the centre of the iris in
  // eye distances, r: its length as a share of the iris radius. Brightness here is linear light (a white is about 0.4, a brown iris 0.02).
  vec3 eyeNoGlint(sampler2D t, vec2 centre, vec3 c, vec2 q, float r, float unit, vec2 dx, vec2 dy) {
    if (r > 1.0) return c;
    vec3 k[7]; float usual = 0.0;
    for (int i = 0; i < 7; i++) {
      float a = 0.17 + float(i) * 0.467; // 10 to 170 degrees
      vec2 p = centre + unit * max(length(q), 0.3 * length(q) / max(r, 1e-4)) * vec2(cos(a), sin(a));
      k[i] = textureGrad(t, vec2(p.x, 1.0 - p.y), dx, dy).rgb;
    }
    // the middle one of the seven: lamps cover fewer than half of them, and the darkest (a lash, the edge) made pale eyes dark
    for (int i = 0; i < 7; i++) { int less = 0; for (int j = 0; j < 7; j++) if (eyeLum(k[j]) < eyeLum(k[i]) || (j < i && eyeLum(k[j]) == eyeLum(k[i]))) less++; if (less == 3) usual = eyeLum(k[i]); }
    vec3 sum = vec3(0.0); float w = 0.0;
    for (int i = 0; i < 7; i++) { float wi = 1.0 - smoothstep(usual * 1.3, usual * 2.2 + 0.03, eyeLum(k[i])) + 0.001; sum += k[i] * wi; w += wi; }
    vec3 plain = sum / w;
    plain *= mix(1.1, 0.7, smoothstep(-0.1, 0.45, -q.y / max(length(q), 1e-4) * r)) * mix(0.35, 1.0, smoothstep(0.22, 0.42, r)); // the upper half lies in the shade of the lid; the pupil is black
    // whatever is brighter is brought down to exactly this brightness: no step, so no outline where the highlight was
    float over = eyeLum(c) / max(eyeLum(plain), 1e-4);
    vec3 calm = mix(c / max(over, 1.0), plain, smoothstep(1.0, 1.6, over));
    return mix(c, calm, 1.0 - smoothstep(0.85, 0.97, r));
  }
  // Fine radial fibres between pupil and edge, and the darker ring at the edge. Only the dark of the iris changes, never a white.
  // r is a share of the iris radius, so it fits an iris of any size in the photo.
  vec3 eyeIris(vec3 c, vec2 q, float r) {
    float iris = 1.0 - smoothstep(0.2, 0.35, eyeLum(c));
    float a = atan(q.y, q.x);
    float fibre = sin(a * 41.0 + 6.0 * reliefNoise(q * 70.0)) * (0.6 + 0.4 * reliefNoise(q * 150.0 + 7.0));
    float band = smoothstep(0.35, 0.53, r) * (1.0 - smoothstep(0.88, 1.06, r));
    c *= 1.0 + (0.08 * fibre + 0.35) * band * iris; // the lids' shade on top of the photo's own would leave brown eyes black
    float limbus = smoothstep(0.8, 0.98, r) * (1.0 - smoothstep(1.02, 1.15, r));
    return c * (1.0 - 0.3 * limbus * iris);
  }`;
