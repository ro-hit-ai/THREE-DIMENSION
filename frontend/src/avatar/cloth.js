// Cloth in the shader: where a point of the body is on its garment, and the patterns drawn there. Everything is worked out from the rest pose,
// so patterns move with the cloth and need no picture files.
import * as THREE from 'three';
import { PATTERNS } from './wardrobe.js';

// The arm of the shipped body in its rest pose (metres, left side): shoulder, elbow and the way to the hand.
export const ARM = { shoulder: [0.21, 1.428, -0.025], elbow: [0.416, 1.23, -0.019], hand: [0.588, 1.046, 0.081], upper: 0.286, lower: 0.271 };
const v3 = (a) => `vec3(${a.map((v) => v.toFixed(4)).join(', ')})`;
const unit = (a, b) => { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d); return d.map((v) => v / l); };

export const CLOTH_GLSL = /* glsl */`
  varying vec3 vCloth;
  float clothHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float clothNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(clothHash(i), clothHash(i + vec2(1.0, 0.0)), f.x), mix(clothHash(i + vec2(0.0, 1.0)), clothHash(i + vec2(1.0)), f.x), f.y); }
  float clothEdge(float d) { float w = max(fwidth(d), 1e-5); return 1.0 - smoothstep(-w, w, d); } // 1 inside (d < 0), one pixel soft
  vec3 clothHue(float h) { return pow(clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0), vec3(1.6)) * 0.85 + 0.03; }
  /** Metres round and along the garment. part 0: body, 1: arm (along = from the shoulder), 2: leg. */
  vec2 clothAt(vec3 p, int part) {
    if (part != 1 && part != 2) return vec2(part == 0 ? atan(p.x, abs(p.z + 0.01)) * 0.16 : p.x, p.y); // front and back mirror each other: no seam where the angle jumps
    vec3 q = vec3(abs(p.x), p.yz);
    if (part == 2) return vec2(atan(q.x - 0.1, abs(q.z)) * 0.085, q.y);
    vec3 d1 = ${v3(unit(ARM.shoulder, ARM.elbow))}, d2 = ${v3(unit(ARM.elbow, ARM.hand))}, r = q - ${v3(ARM.shoulder)};
    float a = dot(r, d1); vec3 d = d1;
    if (a > ${ARM.upper.toFixed(3)}) { r = q - ${v3(ARM.elbow)}; d = d2; a = ${ARM.upper.toFixed(3)} + max(0.0, dot(r, d2)); }
    vec3 side = normalize(cross(d, vec3(0.0, 0.0, 1.0)));
    return vec2(atan(dot(r, vec3(0.0, 0.0, 1.0)), abs(dot(r, side))) * 0.055, a);
  }
  vec3 clothPattern(int kind, vec2 p, vec3 a, vec3 b, out float shine) {
    shine = 0.0;
    if (kind == ${PATTERNS.indexOf('stripes')}) return mix(a, b, clothEdge(abs(fract(p.y / 0.05) - 0.5) - 0.25));
    if (kind == ${PATTERNS.indexOf('pinstripe')}) return mix(a, b, 0.8 * clothEdge(abs(fract(p.x / 0.02) - 0.5) - 0.045));
    if (kind == ${PATTERNS.indexOf('check')}) {
      vec2 g = abs(fract(p / 0.06) - 0.5), t = abs(fract(p / 0.06 + 0.5) - 0.5);
      return mix(mix(a, b, 0.5 * (clothEdge(g.x - 0.25) + clothEdge(g.y - 0.25))), mix(a, vec3(1.0), 0.5), 0.5 * max(clothEdge(t.x - 0.02), clothEdge(t.y - 0.02)));
    }
    if (kind == ${PATTERNS.indexOf('dots')}) { vec2 c = p / 0.036; c.x += 0.5 * mod(floor(c.y), 2.0); return mix(a, b, clothEdge(length(fract(c) - 0.5) - 0.26)); }
    if (kind == ${PATTERNS.indexOf('hearts')}) {
      vec2 c = p / 0.05; c.x += 0.5 * mod(floor(c.y), 2.0); vec2 q = (fract(c) - vec2(0.5, 0.45)) * 3.4; q.y -= 0.75 * sqrt(abs(q.x)) - 0.25;
      return mix(a, b, clothEdge(dot(q, q) - 0.75));
    }
    if (kind == ${PATTERNS.indexOf('floral')}) {
      vec3 col = a;
      for (int i = 0; i < 2; i++) {
        vec2 c = p / (i == 0 ? 0.075 : 0.045) + float(i) * 7.3, id = floor(c); float h = clothHash(id + float(i)), h2 = clothHash(id + 9.1);
        vec2 q = fract(c) - 0.5 - 0.22 * (vec2(h, h2) - 0.5); float an = atan(q.y, q.x) + 6.28 * h, r = length(q);
        float petal = r - (i == 0 ? 0.36 : 0.26) * (0.62 + 0.38 * cos(an * 5.0)), leaf = abs(q.y * cos(6.28 * h2) - q.x * sin(6.28 * h2)) - 0.06 * (1.0 - r / 0.46);
        if (i == 0) col = mix(col, mix(vec3(0.03, 0.2, 0.07), a, 0.3), clothEdge(max(leaf, r - 0.46)));
        col = mix(col, mix(b, h > 0.5 ? vec3(1.0) : b, 0.45), clothEdge(petal)); col = mix(col, mix(b * 0.35, vec3(0.9, 0.55, 0.05), 0.6), clothEdge(r - 0.075));
      }
      return col;
    }
    if (kind == ${PATTERNS.indexOf('zigzag')}) return mix(a, b, clothEdge(abs(fract((p.y + 0.4 * abs(fract(p.x / 0.05) - 0.5) * 0.05) / 0.04) - 0.5) - 0.22));
    if (kind == ${PATTERNS.indexOf('camo')}) {
      float n = 0.65 * clothNoise(p / 0.045) + 0.35 * clothNoise(p / 0.018 + 5.0), m = 0.65 * clothNoise(p / 0.05 + 31.0) + 0.35 * clothNoise(p / 0.02 + 11.0);
      return mix(mix(mix(a, b, clothEdge(0.52 - n)), mix(a, b, 0.5) * 0.45, clothEdge(0.6 - m)), vec3(0.012), clothEdge(0.7 - 0.5 * (n + m) - 0.06));
    }
    if (kind == ${PATTERNS.indexOf('tiedye')}) {
      vec2 q = p - vec2(0.02, 1.27); float r = length(q), w = atan(q.y, q.x) + 24.0 * r + 1.2 * clothNoise(q / 0.02), k = 0.5 + 0.5 * sin(w * 3.0);
      vec3 c = mix(a, b, smoothstep(0.15, 0.85, k)); c = mix(c, clothHue(0.1 * w + r * 2.0), 0.35);
      return mix(c, vec3(0.9), 0.55 * smoothstep(0.62, 0.95, clothNoise(vec2(w * 2.0, r / 0.02))));
    }
    if (kind == ${PATTERNS.indexOf('rainbow')}) return clothHue(floor(p.y / 0.035) / 9.0);
    if (kind == ${PATTERNS.indexOf('galaxy')}) {
      float n = 0.6 * clothNoise(p / 0.08) + 0.4 * clothNoise(p / 0.03 + 3.0); vec2 c = p / 0.012, id = floor(c); float h = clothHash(id);
      vec3 col = mix(vec3(0.006, 0.006, 0.035), mix(a, b, clothNoise(p / 0.1 + 9.0)) * 0.7, smoothstep(0.4, 0.8, n));
      return col + step(0.82, h) * (1.0 - smoothstep(0.0, 0.32, length(fract(c) - 0.5))) * vec3(0.9, 0.95, 1.0);
    }
    if (kind == ${PATTERNS.indexOf('sequins')}) {
      vec2 c = p / 0.009; c.x += 0.5 * mod(floor(c.y), 2.0); vec2 id = floor(c); float h = clothHash(id), r = length(fract(c) - 0.5);
      shine = (1.0 - smoothstep(0.42, 0.5, r)); return mix(a, b, step(0.72, h)) * (0.55 + 0.9 * clothHash(id + 4.0)) * (0.5 + 0.5 * shine);
    }
    return a;
  }`;

/** The words or picture on the chest: 14 cm wide, on the front only. */
export const PRINT_GLSL = /* glsl */`
  uniform sampler2D printMap; uniform float printOn;
  vec3 withPrint(vec3 c, vec3 p) {
    vec2 at = vec2(p.x / 0.17 + 0.5, (p.y - 1.215) / 0.17);
    if (printOn < 0.5 || p.z < 0.02 || at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) return c;
    vec4 t = texture2D(printMap, at); return mix(c, t.rgb, t.a);
  }`;

// Character > Female's picture (Female_Adult_01): mean brightness (linear) of her shirt and her jeans, measured on body.jpg with its skin mask
const HER_SHIRT = 0.27, HER_JEANS = 0.06;

/** The man's picture: where shirt, trousers and shoes are in it (Male_Adult_08). */
const MAN_DRESS = `${CLOTH_GLSL}\n${PRINT_GLSL}\n uniform vec3 dressOn, topA, topB, legA, legB, shoeA; uniform vec3 legC; uniform int topKind, legKind, legStyle; float clothShine = 0.0, legSkin = 0.0; // needs skinTone
      vec3 dress(vec3 c, vec2 uv, float skinHere) {
        vec2 at = vec2(min(uv.x, 1.0 - uv.x), 1.0 - uv.y); float lum = dot(c, vec3(0.333)), sh = 0.0; vec3 made = c;
        bool high = vCloth.y > 1.06; // the shoulder seams reach into the trousers' part of the picture
        if (at.y < 0.465 && at.x < 0.305 && !high) { // trousers
          if (legStyle > 0) { // under a skirt (outfit.js makes the legs slim): 1 bare, with shorts high up, 2 leggings; the hem becomes the top of the shoe
            float fold = lum / 0.0233;
            if (vCloth.y < 0.1) return (dressOn.z > 0.5 ? shoeA : vec3(0.014)) * clamp(fold, 0.7, 1.1);
            if (legStyle == 1 && vCloth.y < 0.64) { legSkin = 1.0; return skinTone * clamp(pow(fold, 0.12), 0.88, 1.06); }
            return legC * clamp(pow(fold, 0.3), 0.6, 1.15);
          }
          if (dressOn.y < 0.5) return c;
          made = clothPattern(legKind, clothAt(vCloth, 2), legA, legB, sh) * clamp(pow(lum / 0.0233, 0.55), 0.35, 1.5);
        } else if (vCloth.y < 0.2) { // shoes, their heels too: the sole and the inside stay dark
          if (dressOn.z < 0.5) return c;
          made = shoeA * clamp(0.62 + lum * 9.0, 0.0, 1.5); made = mix(made, vec3(0.012), 1.0 - smoothstep(0.012, 0.02, vCloth.y)); clothShine = 0.35 * dressOn.z;
          return made;
        } else if (at.y > 0.865 && at.x > 0.4 && c.b < 1.45 * c.r) return c; // the undershirt in the open collar
        else {
          int part = at.x < 0.305 && (at.y > 0.44 || high) ? 1 : 0; if (high && at.y < 0.465 && lum < 0.12) lum = 0.33; // the picture is dark there: a black patch on the shoulder
          if (dressOn.x > 0.5) made = clothPattern(topKind, clothAt(vCloth, part), topA, topB, sh) * clamp(lum / 0.362, 0.25, 1.35);
          if (part == 0) made = withPrint(made, vCloth);
        }
        clothShine = sh; return mix(made, c, skinHere);
      }`;

/** Her picture: the shirt is pink, the jeans blue, the shoes nearly black. vClothPart says arm, leg or body. */
const HER_DRESS = /* glsl */`
  varying float vClothPart; uniform vec3 dressOn, topA, topB, legA, legB, shoeA; uniform vec3 legC; uniform int topKind, legKind, legStyle; float clothShine = 0.0, legSkin = 0.0; // needs skinTone
  vec3 dress(vec3 c, vec2 uv, float skinHere) {
    if (skinHere > 0.98) return c;
    float lum = dot(c, vec3(0.333)), sh = 0.0; vec3 made = c; int part = int(vClothPart + 0.5);
    bool blue = c.b > 1.05 * c.r, pink = c.r > 1.4 * c.b && lum > 0.02;
    if (uv.y > 0.7 && vCloth.y < 0.2) { // shoes: a part of the picture of their own (her hands are beside them). By their colour, shoe and jeans went into each other in patches
      if (dressOn.z < 0.5) return c;
      made = shoeA * clamp(0.62 + lum * 9.0, 0.0, 1.5); made = mix(made, vec3(0.012), 1.0 - smoothstep(0.012, 0.02, vCloth.y)); clothShine = 0.35 * dressOn.z;
      return mix(made, c, skinHere);
    }
    if (part == 2 || blue || (vCloth.y < 1.05 && !pink && part == 0)) { // jeans (her shirt has no blue)
      float fold = lum / ${HER_JEANS.toFixed(3)};
      if (legStyle > 0) { // under a skirt: 1 bare (with shorts high up), 2 leggings
        if (vCloth.y < 0.062) return dressOn.z > 0.5 ? shoeA : vec3(0.026, 0.017, 0.014); // the heel of the shoe, brown as the rest
        if (legStyle == 1 && vCloth.y < 0.64) { legSkin = 1.0; return skinTone * clamp(pow(fold, 0.03), 0.96, 1.02); } // next to nothing of the jeans' folds and seams
        return legC * clamp(pow(fold, 0.3), 0.6, 1.15);
      }
      if (dressOn.y < 0.5) return c;
      made = clothPattern(legKind, clothAt(vCloth, 2), legA, legB, sh) * clamp(pow(fold, 0.55), 0.35, 1.5);
    } else {
      int at = part == 1 ? 1 : 0; if (vCloth.y > 1.38 && lum < 0.12) lum = 0.9 * ${HER_SHIRT.toFixed(3)}; // the picture is dark there: a black patch on the shoulder
      if (dressOn.x > 0.5) made = clothPattern(topKind, clothAt(vCloth, at), topA, topB, sh) * clamp(lum / ${HER_SHIRT.toFixed(3)}, 0.25, 1.35);
      if (at == 0) made = withPrint(made, vCloth);
    }
    clothShine = sh; return mix(made, c, skinHere);
  }`;

/**
 * What the body's own shader needs to dress shirt, trousers and shoes. On the shipped picture only the colour changes: folds, seams and buttons stay.
 * woman: Character > Female. Her picture is laid out otherwise, so her shirt, jeans and shoes are told apart by their colours and by the bones
 * a point moves with (attribute clothPart: 0 body, 1 arm, 2 leg); clothAt is where the point is in the man's measures (womanFit.js).
 */
export function bodyDress({ woman = false } = {}) {
  const uniforms = {
    dressOn: { value: new THREE.Vector3() }, topA: { value: new THREE.Color() }, topB: { value: new THREE.Color() }, legA: { value: new THREE.Color() }, legB: { value: new THREE.Color() }, shoeA: { value: new THREE.Color() },
    topKind: { value: 0 }, legKind: { value: 0 }, legStyle: { value: 0 }, legC: { value: new THREE.Color() }, printMap: { value: null }, printOn: { value: 0 },
  };
  return {
    uniforms,
    vertex: woman ? (s) => `varying vec3 vCloth; varying float vClothPart; attribute vec3 clothAt; attribute float clothPart;\n${s}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCloth = clothAt; vClothPart = clothPart;')
      : (s) => `varying vec3 vCloth;\n${s}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCloth = position;'),
    head: woman ? `${CLOTH_GLSL}\n${PRINT_GLSL}\n${HER_DRESS}` : MAN_DRESS,
  };
}

/**
 * Cloth for things made in code (jackets, kurtas, scarves). part comes per vertex; the garment is cut by its rest pose, so its edges are clean lines:
 * cut = [open width at the hem, open width at the chest, sleeve length (0: no sleeves), hem height], neck = height of the neck line.
 */
export function clothMaterial({ a, b, kind = 'plain', cut = [0, 0, 1, -9], neck = 9, trim = 0, lapel = 0, print = null, rough = 0.85, metal = 0 }) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: rough, metalness: metal, side: THREE.DoubleSide });
  const uniforms = { clothA: { value: new THREE.Color(a) }, clothB: { value: new THREE.Color(b) }, clothKind: { value: Math.max(0, PATTERNS.indexOf(kind)) }, clothCut: { value: new THREE.Vector4(...cut) },
    clothTrim: { value: new THREE.Vector3(neck, trim, lapel) }, printMap: { value: print }, printOn: { value: print ? 1 : 0 } };
  m.customProgramCacheKey = () => 'wardrobe-cloth';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    // CLOTH_AT (Character > Female, outfit.js): the garment lies on her, its pattern and cut are drawn where it is in the man's measures
    s.vertexShader = `attribute float part; varying float vPart; varying vec3 vCloth;\n#ifdef CLOTH_AT\nattribute vec3 clothAt;\n#endif\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef CLOTH_AT\n vCloth = clothAt;\n#else\n vCloth = position;\n#endif\n vPart = part;');
    s.fragmentShader = `varying float vPart; uniform vec3 clothA, clothB, clothTrim; uniform int clothKind; uniform vec4 clothCut; float clothShine = 0.0;\n${CLOTH_GLSL}\n${PRINT_GLSL}\n${s.fragmentShader}`
      .replace('#include <map_fragment>', /* glsl */`
        int part = int(vPart + 0.5); vec2 on = clothAt(vCloth, part); float edge = 9.0, x = abs(vCloth.x);
        if (part == 1) { if (clothCut.z <= 0.0) discard; edge = clothCut.z - on.y; }
        else if (part == 0) {
          edge = min(vCloth.y - clothCut.w, clothTrim.x - vCloth.y);
          if (clothCut.x > 0.0 && vCloth.z > 0.0) edge = min(edge, x - mix(clothCut.x, clothCut.y, smoothstep(0.95, 1.42, vCloth.y)));
        }
        if (edge < 0.0) discard;
        vec3 made = clothPattern(clothKind, on, clothA, clothB, clothShine);
        if (part == 0) made = withPrint(made, vCloth);
        float open = x - mix(clothCut.x, clothCut.y, smoothstep(0.95, 1.42, vCloth.y));
        // the lapel's edges are worked out for every pixel and only then used or not: clothEdge compares neighbouring pixels, and inside the
        // condition a neighbour below the lapel had no value, which drew a dotted line across the stomach
        float lapel = open - clothTrim.z * smoothstep(1.17, 1.4, vCloth.y), lapelIn = clothEdge(lapel), lapelSeam = clothEdge(abs(lapel) - 0.0012);
        if (clothTrim.z > 0.0 && part == 0 && vCloth.z > 0.0 && vCloth.y > 1.17) { made = mix(made, clothB, lapelIn); made *= 1.0 - 0.6 * lapelSeam; }
        if (clothTrim.y > 0.0) made = mix(made, clothB, clothEdge(edge - clothTrim.y));
        made *= 0.93 + 0.07 * sin(vCloth.x * 2600.0) * sin(vCloth.y * 2600.0) * (1.0 - smoothstep(0.0003, 0.0009, fwidth(vCloth.y))); // the weave, close up
        if (!gl_FrontFacing) made *= 0.55; // the lining, in the shade
        diffuseColor.rgb = made;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.25, clothShine);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.7, clothShine);');
  };
  m.userData.cartoon = { cut: m.onBeforeCompile }; // drawing.js: its outline ends where the garment does
  return m;
}
