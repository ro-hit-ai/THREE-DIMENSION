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

/** Height of the skin or cloth at uv: \`pores\` per uv unit, faded out when they get smaller than the pixels. poreDepth 0: the picture's own detail only (the face, whose pores are SKIN_DETAIL_GLSL). */
export const reliefFragment = ({ map, uv, pores, poreDepth, detailDepth, amount = '1.0' }) => {
  const pore = (at) => (poreDepth > 0 ? `pd * reliefPores(${at} * ${pores.toFixed(1)}) + ` : '');
  return /* glsl */`
  {
    vec2 ru = ${uv}, rx = dFdx(ru), ry = dFdy(ru);
    float fine = 1.0 - smoothstep(0.35, 0.9, length(fwidth(ru)) * ${pores.toFixed(1)});
    float k = ${amount}, pd = ${poreDepth.toFixed(6)} * fine, dd = ${detailDepth.toFixed(6)};
    float h0 = ${pore('ru')}dd * reliefDetail(${map}, ru);
    float h1 = ${pore('(ru + rx)')}dd * reliefDetail(${map}, ru + rx);
    float h2 = ${pore('(ru + ry)')}dd * reliefDetail(${map}, ru + ry);
    normal = reliefNormal(-vViewPosition, normal, faceDirection, h0 * k, h1 * k, h2 * k);
  }`;
};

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

/** Hair shines in a band across the strands (Kajiya-Kay): a sharp highlight in the light's colour and a wide one in the hair's. Needs vHairAlong (view space), hairRandom, hairOpen and hairGlint (how much this bit of a hair shines, about 0.3..1.7). */
const hairLight = (sharp, wide, through) => /* glsl */`
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 T = normalize(vHairAlong), V = normalize(vViewPosition);
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
      vec3 L = directionalLights[i].direction, H = normalize(L + V);
      float lit = smoothstep(-0.25, 0.6, dot(nonPerturbedNormal, L));
      vec3 t1 = normalize(T + nonPerturbedNormal * (-0.06 + 0.1 * hairRandom)), t2 = normalize(T + nonPerturbedNormal * (0.1 + 0.16 * hairRandom));
      float d1 = dot(t1, H), d2 = dot(t2, H);
      float s1 = pow(sqrt(max(0.0, 1.0 - d1 * d1)), 130.0), s2 = pow(sqrt(max(0.0, 1.0 - d2 * d2)), 26.0);
      reflectedLight.directSpecular += directionalLights[i].color * lit * hairOpen * (${sharp} * s1 * hairGlint + ${wide} * s2 * mix(1.0, hairGlint, 0.5) * (diffuseColor.rgb + 0.004));
      // light from behind comes through the thin hair at the outline
      float edge = 1.0 - abs(dot(nonPerturbedNormal, V));
      reflectedLight.directSpecular += directionalLights[i].color * hairOpen * smoothstep(0.0, 0.7, -dot(V, L)) * edge * edge * edge * ${through} * (diffuseColor.rgb + 0.01);
    }
  }
  #endif`;
/** Short and close-cut hair, beards. */
export const HAIR_LIGHT = hairLight('0.025', '0.6', '0.0');
/** Combed, hanging hair: silkier. hairSheen: how strong the wide band is (the stylized look wants a narrow one). */
export const SILK_LIGHT = hairLight('0.06', '0.95 * hairSheen', '0.55');
/** The same for hair that falls below the head. hairFall: 1 on the head, less further down, where the white shine of so many tips made dark ends grey. */
export const FALL_LIGHT = hairLight('0.06 * hairFall', '0.95 * hairSheen * mix(0.45, 1.0, hairFall)', '0.55 * hairFall');

/**
 * Stylized look only (a `calm` of drawing.js): dark hair without a shine of its own strands gets a painted one, or it is one flat black shape. Lighter hair stays as it is.
 * how: 'along' for combed hair, a band across the way it lies (`way`: GLSL, that direction in view space); 'round' for short and curly hair, a soft patch on the side of the lamp.
 * share: GLSL 0..1, how much of this place is hair; vary: GLSL, how much this bit of hair catches the light (about 1).
 */
export const darkHairShine = ({ how, way = '', share = '1.0', vary = '1.0', most }) => /* glsl */`
#if NUM_DIR_LIGHTS > 0
{
  float shineGrey = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)), shine = 0.0;
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) { // the lamp in front, and more weakly those behind
    vec3 shineL = directionalLights[i].direction, shineH = normalize(shineL + normalize(vViewPosition));
    float shineLit = smoothstep(-0.1, 0.5, dot(normal, shineL)) * (i == 0 ? 1.0 : 0.35);
    ${how === 'along' ? `float shineD = dot(normalize(normalize(${way}) + normal * 0.1), shineH); shine = max(shine, shineLit * smoothstep(0.35, 0.85, pow(max(0.0, 1.0 - shineD * shineD), 5.0)));` : 'shine = max(shine, shineLit * smoothstep(0.76, 1.0, dot(normal, shineH)));'}
  }
  diffuseColor.rgb += (diffuseColor.rgb + 0.02) / (shineGrey + 0.02) * ${most.toFixed(3)} * shine * (1.0 - smoothstep(0.02, 0.06, shineGrey)) * (${share}) * (${vary});
}
#endif
`;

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
  }`;

/**
 * Fine skin, in the head's own space (metres, rest pose, so it stays on the skin when the face moves): pores, the network of fine lines
 * between them, the upright lines of the lips, and faint blotches of colour. Built in code, no texture files.
 * Real sizes: pores 0.55 mm apart on the forehead, 0.8 mm on the nose and cheeks, where they are also wider and deeper; the lines between
 * them about 1.6 mm apart and some hundredths of a millimetre deep. Each piece gives its height's slope directly (no extra samples), and
 * fades out once it is smaller than a pixel: then it only makes the skin a little less shiny, as many tiny pits do.
 */
export const SKIN_DETAIL = { poreGap: [0.00055, 0.0008], poreDepth: [0.000025, 0.00008], lineGap: 0.0016, lineDepth: 0.000016, lipGap: 0.0011, lipDepth: 0.00002 };
export const SKIN_DETAIL_GLSL = /* glsl */`
  vec3 skinHash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  // the nearest pore (one per cell, somewhere in its middle): the 8 cells around the nearer corner are enough
  vec4 skinPore(vec3 q) {
    vec3 i = floor(q), f = fract(q), o = step(0.5, f) - 1.0, best = vec3(0.0); float d = 9.0, r = 0.0;
    for (int k = 0; k < 8; k++) {
      vec3 g = o + vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)), h = skinHash3(i + g + 17.0), v = f - g - 0.25 - 0.5 * h;
      float e = dot(v, v);
      if (e < d) { d = e; best = v; r = h.x; }
    }
    return vec4(best, r); // from the pore to here, in cells; its own random number
  }
  // the nearest and second nearest points of a network: the lines lie where both are equally near
  void skinNet(vec3 q, out vec3 v1, out vec3 v2) {
    vec3 i = floor(q), f = fract(q); float d1 = 9.0, d2 = 9.0; v1 = vec3(1.0); v2 = vec3(1.0);
    for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec3 g = vec3(float(x), float(y), float(z)), v = f - g - 0.1 - 0.8 * skinHash3(i + g + 71.0); float e = dot(v, v);
      if (e < d1) { d2 = d1; v2 = v1; d1 = e; v1 = v; } else if (e < d2) { d2 = e; v2 = v; }
    }
  }
  float skinValue(vec3 p) { // smooth noise 0..1
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    float a = mix(skinHash3(i).x, skinHash3(i + vec3(1, 0, 0)).x, f.x), b = mix(skinHash3(i + vec3(0, 1, 0)).x, skinHash3(i + vec3(1, 1, 0)).x, f.x);
    float c = mix(skinHash3(i + vec3(0, 0, 1)).x, skinHash3(i + vec3(1, 0, 1)).x, f.x), d = mix(skinHash3(i + vec3(0, 1, 1)).x, skinHash3(i + vec3(1, 1, 1)).x, f.x);
    return mix(mix(a, b, f.y), mix(c, d, f.y), f.z);
  }
  // where pores are big (nose, cheeks), where the lips are: places on the shipped head
  float skinBigPores(vec3 p) {
    float x = abs(p.x), front = smoothstep(0.04, 0.08, p.z);
    float nose = (1.0 - smoothstep(0.014, 0.03, x)) * smoothstep(1.636, 1.645, p.y) * (1.0 - smoothstep(1.685, 1.705, p.y)) * smoothstep(0.11, 0.13, p.z);
    float cheek = smoothstep(0.018, 0.032, x) * (1.0 - smoothstep(0.066, 0.08, x)) * smoothstep(1.59, 1.615, p.y) * (1.0 - smoothstep(1.655, 1.672, p.y)) * front;
    return max(nose, 0.75 * cheek);
  }
  float skinLips(vec3 p) {
    float x = abs(p.x);
    return (1.0 - smoothstep(0.018, 0.026, x)) * smoothstep(1.603, 1.608, p.y) * (1.0 - smoothstep(1.629, 1.634, p.y)) * smoothstep(0.105, 0.118, p.z + 0.5 * x);
  }
  float skinPit = 0.0, skinLine = 0.0, skinBlur = 1.0;
  /** The slope of the fine skin at p (head space; metres per metre) and, in skinPit / skinLine, how deep in a pore or a line this spot is (0..1). px: metres per pixel. */
  vec3 skinDetail(vec3 p, float px) {
    float big = skinBigPores(p), lip = skinLips(p);
    float gap = mix(${SKIN_DETAIL.poreGap[0]}, ${SKIN_DETAIL.poreGap[1]}, big);
    float seeP = (1.0 - smoothstep(0.22, 0.5, px / gap)) * (1.0 - lip), seeL = 1.0 - smoothstep(0.12, 0.3, px / ${SKIN_DETAIL.lineGap});
    skinBlur = 1.0 - 0.5 * (seeP + seeL); // how much of it is too small to see: it still roughens the skin
    vec3 slope = vec3(0.0);
    skinPit = 0.0; skinLine = 0.0;
    if (seeP > 0.03) { // (below that it would change nothing that shows: the work is skipped)
      vec4 pore = skinPore(p / gap);
      float R = 0.16 + 0.12 * pore.w * (0.5 + big), k = exp(-dot(pore.xyz, pore.xyz) / (R * R)), depth = mix(${SKIN_DETAIL.poreDepth[0]}, ${SKIN_DETAIL.poreDepth[1]}, big) * (0.6 + 0.8 * pore.w) * seeP;
      skinPit = k * seeP;
      slope += depth * 2.0 / (R * R) * k * pore.xyz / gap; // the height is -depth * k
    }
    if (seeL > 0.03) {
      vec3 v1, v2;
      vec3 q = p / ${SKIN_DETAIL.lineGap} * vec3(1.0, 1.35, 1.0); // a little longer across than up and down, as the lines of a face run
      skinNet(q, v1, v2);
      float vary = 0.15 + 0.85 * pow(skinValue(p / 0.0021), 2.0); // some lines deep, most faint or gone: not a pattern of closed cells
      float d1 = length(v1), d2 = length(v2), e = d2 - d1, W = 0.07, k = exp(-e * e / (W * W)), depth = ${SKIN_DETAIL.lineDepth} * seeL * vary * (1.0 - 0.6 * lip);
      skinLine = k * seeL * vary * (1.0 - 0.6 * lip);
      vec3 de = (v2 / max(d2, 1e-5) - v1 / max(d1, 1e-5)) * vec3(1.0, 1.35, 1.0) / ${SKIN_DETAIL.lineGap};
      slope += depth * 2.0 * e / (W * W) * k * de;
    }
    if (lip > 0.001) { // lips: fine lines from top to bottom
      float seeLip = 1.0 - smoothstep(0.15, 0.35, px / ${SKIN_DETAIL.lipGap});
      float u = p.x / ${SKIN_DETAIL.lipGap} + 0.5 * sin(p.y * 700.0 + p.x * 300.0), e = fract(u) - 0.5, W = 0.13, k = exp(-e * e / (W * W));
      float depth = ${SKIN_DETAIL.lipDepth} * lip * seeLip;
      skinLine = max(skinLine, k * lip * seeLip);
      slope += depth * 2.0 * e / (W * W) * k * vec3(1.0 / ${SKIN_DETAIL.lipGap} + 150.0 * cos(p.y * 700.0 + p.x * 300.0), 350.0 * cos(p.y * 700.0 + p.x * 300.0), 0.0);
    }
    return slope;
  }
  /** Faint blotches of colour that every skin has, a few per centimetre: a little redder here, a little paler there. */
  vec3 skinBlotch(vec3 p) {
    float n = 0.65 * skinValue(p / 0.011) + 0.35 * skinValue(p / 0.0042 + 5.0) - 0.5;
    return vec3(1.0 + 0.07 * n, 1.0 + 0.025 * n, 1.0 + 0.02 * n);
  }`;

/**
 * Light under the skin: the small bumps above are seen in white light, but red light comes out of the skin a little further on and does
 * not show them, so their shading is less deep and slightly red (the skin looks soft, not like a hard plastic with a pattern pressed in).
 * Wraps three.js's own direct light, so shadows count. Needs \`skinFlatN\` (the normal without the fine bumps) and \`skinSoft\` (0..1).
 */
export const SKIN_LIGHT_GLSL = /* glsl */`
  void RE_Direct_Skin(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
    RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    if (skinSoft > 0.0) {
      float bumped = saturate(dot(geometryNormal, directLight.direction)), flat0 = saturate(dot(skinFlatN, directLight.direction));
      reflectedLight.directDiffuse += (flat0 - bumped) * vec3(0.75, 0.35, 0.2) * skinSoft * directLight.color * BRDF_Lambert(material.diffuseColor);
    }
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Skin`;
