// Photo face patch: maps the face texture (from the backend) onto the front of the stylised head.
//
// The texture is a levelled, cropped photo of the face with landmark positions given as fractions (u right, v down).
// The head is an ellipsoid (half width a, half height ry, depth rz, centre height cy above the head pivot). A texture
// point (u, v) is placed on the ellipsoid by *angles*, not by flat projection:
//     longitude  phi(u)   = (u - eyeMidU) * kPhi          (kPhi chosen so the eyes land on the character's eyes)
//     latitude   theta(v) = thetaEye + (v - eyeV) * kTheta (kTheta chosen so the mouth lands on the character's mouth)
//     point = ( a cos(theta) sin(phi),  cy + ry sin(theta),  rz cos(theta) cos(phi) )
// Mapping by angle instead of orthographic projection keeps the photo from being stretched where the head turns away
// (cheeks, jaw). The patch follows the head surface exactly (plus a tiny outward offset against z-fighting).
//
// Pure functions only, so the mapping is unit-testable without a browser.
import * as THREE from 'three';

export const SKULL = { ry: 0.125, rz: 0.115, cy: 0.125 }; // ellipsoid radii / centre height above the head pivot (metres)
export const FEATURE_Y = { eyes: 0.14, mouth: 0.055 }; // where the modelled eyes and mouth sit (head-pivot space)
export const PATCH_OFFSET = 0.0012; // metres outside the skin
const MAX_ANGLE = 1.45; // never wrap past the side of the head (83 degrees)

/**
 * @param landmarks texture landmark fractions { right_eye:[u,v], left_eye:[u,v], nose:[u,v], mouth:[u,v], ... }
 * @param headHalfWidth half width of the character's skull (metres)
 * @param eyeX distance of each modelled eye from the centre line (metres)
 */
export function makePatchMapping(landmarks, headHalfWidth, eyeX, { offset = PATCH_OFFSET } = {}) {
  const re = landmarks.right_eye, le = landmarks.left_eye, mouth = landmarks.mouth;
  if (!re || !le || !mouth) throw new Error('landmarks need right_eye, left_eye and mouth');
  const eyeDu = le[0] - re[0];
  const eyeU = (re[0] + le[0]) / 2;
  const eyeV = (re[1] + le[1]) / 2;
  const mouthDv = mouth[1] - eyeV;
  if (!(eyeDu > 0.02) || !(mouthDv > 0.02)) throw new Error('landmarks are not in a plausible face arrangement');

  const a = headHalfWidth, { ry, rz, cy } = SKULL;
  const thetaEye = Math.asin((FEATURE_Y.eyes - cy) / ry);
  const thetaMouth = Math.asin((FEATURE_Y.mouth - cy) / ry);
  const phiEye = Math.asin(Math.min(0.99, eyeX / (a * Math.cos(thetaEye))));
  const kPhi = (2 * phiEye) / eyeDu;
  const kTheta = (thetaMouth - thetaEye) / mouthDv; // negative: v grows downwards, latitude falls

  const clamp = (v) => Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, v));
  const angles = (u, v) => ({ phi: clamp((u - eyeU) * kPhi), theta: clamp(thetaEye + (v - eyeV) * kTheta) });
  function point(u, v) {
    const { phi, theta } = angles(u, v);
    return {
      x: (a + offset) * Math.cos(theta) * Math.sin(phi),
      y: cy + (ry + offset) * Math.sin(theta),
      z: (rz + offset) * Math.cos(theta) * Math.cos(phi),
    };
  }
  return { point, angles, kPhi, kTheta, eyeU, eyeV, thetaEye, thetaMouth, phiEye, halfWidth: a, offset };
}

/** Where the modelled nose should sit so it lines up with the photo's nose (kept near the centre line and a sane height). */
export function nosePlacement(mapping, landmarks) {
  const n = mapping.point(landmarks.nose[0], landmarks.nose[1]);
  return {
    x: Math.max(-0.008, Math.min(0.008, n.x)),
    y: Math.max(0.085, Math.min(0.115, n.y)),
  };
}

/** Grid mesh over the whole texture square (alpha fades the edges out). Counter-clockwise seen from the front. */
export function buildPatchGeometry(mapping, nu = 40, nv = 40) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
  const uv = new Float32Array((nu + 1) * (nv + 1) * 2);
  let k = 0, j = 0;
  for (let iv = 0; iv <= nv; iv++) {
    for (let iu = 0; iu <= nu; iu++) {
      const u = iu / nu, v = iv / nv;
      const p = mapping.point(u, v);
      pos.set([p.x, p.y, p.z], k); k += 3;
      uv.set([u, 1 - v], j); j += 2; // three.js textures have v pointing up
    }
  }
  const idx = [];
  for (let iv = 0; iv < nv; iv++) {
    for (let iu = 0; iu < nu; iu++) {
      const a = iv * (nu + 1) + iu, b = a + 1, c = a + nu + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export const PHOTO_LIGHTING = 'soft'; // 'unlit' | 'soft' - see docs/PHOTO_FACE.md for how this was chosen

/** 'unlit': the photo exactly as shot. 'soft': lit like the skin around it, plus self-lighting so it is not muddy. */
export const PHOTO_EMISSIVE = 0.2; // self-lighting of the 'soft' mode: 0 = lit exactly like the skin
export function makePhotoMaterial(texture, lighting = PHOTO_LIGHTING, emissive = PHOTO_EMISSIVE) {
  const common = { map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  if (lighting === 'unlit') return new THREE.MeshBasicMaterial(common);
  return new THREE.MeshStandardMaterial({ ...common, roughness: 0.8, metalness: 0, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: emissive });
}
