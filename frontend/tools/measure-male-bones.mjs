// Writes src/avatar/maleBones.js: where every bone of the man (Rocketbox Male_Adult_08) is in his rest pose. Character > Female uses it to build
// hair and clothes in the man's measures and hang them on her bones (womanFit.js). Run from frontend/: node tools/measure-male-bones.mjs
import fs from 'node:fs';
import { readBody } from '../test/glbread.js';

const man = readBody(), out = {};
for (const name of man.bones()) out[name] = man.worldOf(name).map((v) => Math.round(v * 1e6) / 1e6);
fs.writeFileSync(new URL('../src/avatar/maleBones.js', import.meta.url), `// Made by tools/measure-male-bones.mjs from public/models/male08/male08.glb: each bone's rest-pose matrix (column-major, metres). Do not edit by hand.
export const MALE_BONES = ${JSON.stringify(out)};
`);
console.log(`${Object.keys(out).length} bones`);
