// What makes the surfaces look real: shader pieces for skin, eyes, cloth and hair. Text only, no three.js objects, so tests can read it.
// They are put into MeshStandardMaterial by maleRig.js (skin, cloth, eyes) and hairFuzz.js / maleRig.js (hair).

/** Small relief: pores on skin and the weave and folds of cloth, taken from the picture's own fine detail plus noise. No texture files. */
export const RELIEF_GLSL = /* glsl */`
  float reliefHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float reliefNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(reliefHash(i), reliefHash(i + vec2(1.0, 0.0)), f.x), mix(reliefHash(i + vec2(0.0, 1.0)), reliefHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // two turned, warped layers, so no grid shows
  float reliefPores(vec2 p) {
    p += 1.3 * vec2(reliefNoise(p * 0.23), reliefNoise(p * 0.23 + 19.0));
    return 0.6 * reliefNoise(mat2(0.8, 0.6, -0.6, 0.8) * p) + 0.4 * reliefNoise(mat2(0.28, -0.96, 0.96, 0.28) * p * 1.9 + 7.0);
  }
  // the picture's fine detail only: its large shadows are light in the photo, not shape
  float reliefDetail(sampler2D t, vec2 uv) {
    const vec3 grey = vec3(0.3, 0.6, 0.1);
    return dot(sqrt(texture2D(t, uv).rgb), grey) - dot(sqrt(texture2D(t, uv, 3.0).rgb), grey);
  }
  /** Bends a normal by the slope of a height (metres) over the screen. */
  vec3 reliefNormal(vec3 pos, vec3 n, float face, float h, float hx, float hy) {
    vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1) * face;
    vec3 grad = sign(det) * ((hx - h) * r1 + (hy - h) * r2);
    return normalize(abs(det) * n - grad);
  }`;

/** Height of the skin or cloth at uv: \`pores\` per uv unit, faded out when they get smaller than the pixels. */
export const reliefFragment = ({ map, uv, pores, poreDepth, detailDepth, amount = '1.0' }) => /* glsl */`
  {
    vec2 ru = ${uv}, rx = dFdx(ru), ry = dFdy(ru);
    float fine = 1.0 - smoothstep(0.35, 0.9, length(fwidth(ru)) * ${pores.toFixed(1)});
    float k = ${amount}, pd = ${poreDepth.toFixed(6)} * fine, dd = ${detailDepth.toFixed(6)};
    float h0 = pd * reliefPores(ru * ${pores.toFixed(1)}) + dd * reliefDetail(${map}, ru);
    float h1 = pd * reliefPores((ru + rx) * ${pores.toFixed(1)}) + dd * reliefDetail(${map}, ru + rx);
    float h2 = pd * reliefPores((ru + ry) * ${pores.toFixed(1)}) + dd * reliefDetail(${map}, ru + ry);
    normal = reliefNormal(-vViewPosition, normal, faceDirection, h0 * k, h1 * k, h2 * k);
  }`;

/**
 * Light that enters skin comes out a little further on, red the furthest: the edge of a shadow is soft and warm instead of grey.
 * Added after the normal lights: what each directional light gives with a wrapped falloff, minus what it already gave. \`amount\` 0..1.
 */
export const skinScatter = (amount) => /* glsl */`
  #if NUM_DIR_LIGHTS > 0
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
    float nl = dot(nonPerturbedNormal, directionalLights[i].direction);
    vec3 wrap = vec3(0.42, 0.16, 0.09);
    vec3 soft = max(vec3(0.0), (vec3(nl) + wrap) / (1.0 + wrap)) - max(0.0, nl);
    reflectedLight.directDiffuse += max(soft, vec3(0.0)) * directionalLights[i].color * RECIPROCAL_PI * diffuseColor.rgb * 0.55 * (${amount});
  }
  #endif`;

/** Hair shines in a band across the strands (Kajiya-Kay): a sharp highlight in the light's colour and a wide one in the hair's. Needs vHairAlong (view space). */
export const HAIR_LIGHT = /* glsl */`
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 T = normalize(vHairAlong), V = normalize(vViewPosition);
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
      vec3 L = directionalLights[i].direction, H = normalize(L + V);
      float lit = smoothstep(-0.25, 0.6, dot(nonPerturbedNormal, L));
      vec3 t1 = normalize(T + nonPerturbedNormal * (-0.06 + 0.1 * hairRandom)), t2 = normalize(T + nonPerturbedNormal * (0.1 + 0.16 * hairRandom));
      float d1 = dot(t1, H), d2 = dot(t2, H);
      float s1 = pow(sqrt(max(0.0, 1.0 - d1 * d1)), 130.0), s2 = pow(sqrt(max(0.0, 1.0 - d2 * d2)), 26.0);
      reflectedLight.directSpecular += directionalLights[i].color * lit * hairOpen * (0.025 * s1 + 0.6 * s2 * (diffuseColor.rgb + 0.004));
    }
  }
  #endif`;

/**
 * Where skin is oily, in the head's own space (metres, rest pose; the shipped head): the middle of the forehead, the ridge and tip of
 * the nose, and a little on the chin. Oily skin is smoother and shines more. 0..1. \`p\` = the head's rest position.
 */
export const SKIN_OIL_GLSL = /* glsl */`
  float skinOil(vec3 p) {
    float x = abs(p.x);
    float front = smoothstep(0.05, 0.08, p.z);
    float forehead = (1.0 - smoothstep(0.025, 0.05, x)) * smoothstep(1.70, 1.715, p.y) * (1.0 - smoothstep(1.75, 1.77, p.y));
    float nose = (1.0 - smoothstep(0.008, 0.02, x)) * smoothstep(1.635, 1.645, p.y) * (1.0 - smoothstep(1.69, 1.705, p.y)) * smoothstep(0.11, 0.13, p.z);
    float chin = (1.0 - smoothstep(0.015, 0.03, x)) * smoothstep(1.57, 1.58, p.y) * (1.0 - smoothstep(1.595, 1.605, p.y)) * smoothstep(0.08, 0.1, p.z);
    return clamp(forehead + nose + 0.6 * chin, 0.0, 1.0) * front;
  }
  // the ears are thin: light from behind shines through them, red (blood under thin skin)
  float skinEar(vec3 p) {
    return smoothstep(0.066, 0.075, abs(p.x)) * smoothstep(1.625, 1.64, p.y) * (1.0 - smoothstep(1.70, 1.715, p.y)) * (1.0 - smoothstep(0.03, 0.05, p.z));
  }`;

/** Light from behind coming through the ears. Needs skinEar and vHeadP. */
export const EAR_LIGHT = /* glsl */`
  #if NUM_DIR_LIGHTS > 0
  {
    float ear = skinEar(vHeadP);
    if (ear > 0.0) for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
      float back = max(0.0, dot(-nonPerturbedNormal, directionalLights[i].direction));
      reflectedLight.directDiffuse += back * ear * directionalLights[i].color * vec3(1.0, 0.42, 0.3) * diffuseColor.rgb * 0.35;
    }
  }
  #endif`;
