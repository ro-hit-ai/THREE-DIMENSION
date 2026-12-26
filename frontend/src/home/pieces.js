// What a flat can be furnished with (docs/MY_PLACE.md): sizes in metres, what it can be covered with, where one sits, and the light it gives. Only numbers and
// words: the shapes are in shapes.js, the rules in plan.js. The front of a piece is +z before it is turned. No three.js here.

/** What things are covered with: [name, colour, stuff (stuff.js), 2nd colour]. */
export const COVERS = {
  cloth: [['Oat linen', '#c9b999', 'linen'], ['Ivory bouclé', '#e4dac8', 'boucle'], ['Olive velvet', '#5f6440', 'velvet'], ['Rust velvet', '#a4502d', 'velvet'], ['Ink velvet', '#2f4059', 'velvet'], ['Stone wool', '#8b8982', 'boucle'], ['Cognac leather', '#97572f', 'leather'], ['Black leather', '#2b2725', 'leather']],
  wood: [['Oak', '#b98d5e', 'wood'], ['Walnut', '#6e452b', 'wood'], ['Black ash', '#2d2926', 'wood'], ['Chalk white', '#e6dfd2', 'plain']],
  table: [['Walnut', '#6e452b', 'wood'], ['Oak', '#b98d5e', 'wood'], ['White marble', '#e4dfd7', 'stone'], ['Green marble', '#3f5a4c', 'stone']],
  lamp: [['Brass', '#b08a4a', 'metal'], ['Black steel', '#26241f', 'metal'], ['Chalk white', '#e6dfd2', 'plain']],
  rug: [['Wool, cream', '#ddd0b8', 'boucle', '#8d7a5e'], ['Wool, clay', '#b06a48', 'boucle', '#e3cfae'], ['Wool, moss', '#6f7452', 'boucle', '#d9cda9'], ['Wool, ink', '#34445a', 'boucle', '#c9bda2']],
  pot: [['Chalk white', '#ddd5c6', 'stone'], ['Terracotta', '#b9683f', 'plain'], ['Charcoal', '#35322f', 'plain']],
  bloom: [['Red tulips', '#cf4a3c', 'leaf'], ['Pink peonies', '#e79aa8', 'leaf'], ['White daisies', '#f4eddd', 'leaf']],
  box: [['Deep red box', '#8e2f33', 'linen'], ['Ivory box', '#e9dcc3', 'linen'], ['Night blue box', '#2f4059', 'linen']],
  jar: [['Amber and vanilla', '#a9632a', 'glaze'], ['Fig and moss', '#5c6b48', 'glaze'], ['Fresh linen', '#ddd6c8', 'glaze']],
  art: [['Two suns', '#e6dac3', 'art'], ['Still hills', '#d8cdb8', 'art'], ['Ink', '#efe8da', 'art']],
};

const seat = (x, z, high = 0.44, yaw = 0) => ({ x, z, yaw, high });
/** size: [wide, deep, high]; on: 'floor' | 'rug' (others may stand on it) | 'wall' | 'high' (hangs from the ceiling) | 'small' (on a table or on the floor); from: how high it begins; top: { high, free: [[x0, z0, x1, z1]] } where small things can stand on it; lamp: { at, power, reach } */
export const PIECES = {
  sofa: { name: 'Deep sofa', group: 'Seats', size: [2.35, 0.98, 0.88], cover: 'cloth', seats: [seat(-0.7, 0.1), seat(0, 0.1), seat(0.7, 0.1)] },
  loveseat: { name: 'Small sofa', group: 'Seats', size: [1.62, 0.9, 0.88], cover: 'cloth', seats: [seat(-0.36, 0.08), seat(0.36, 0.08)] },
  lounge: { name: 'Lounge chair', group: 'Seats', size: [0.76, 0.84, 0.87], cover: 'cloth', seats: [seat(0, 0.08, 0.41)] },
  round: { name: 'Round chair', group: 'Seats', size: [0.86, 0.82, 0.72], cover: 'cloth', seats: [seat(0, 0.08, 0.43)] },
  chair: { name: 'Dining chair', group: 'Seats', size: [0.5, 0.54, 0.8], cover: 'wood', seats: [seat(0, 0.02, 0.47)] },
  pouf: { name: 'Pouf', group: 'Seats', size: [0.56, 0.56, 0.4], cover: 'cloth', seats: [seat(0, 0, 0.41)] },
  bed: { name: 'Bed', group: 'Bedroom', size: [1.76, 2.16, 1.0], cover: 'cloth', seats: [{ x: -0.62, z: 0.35, yaw: -Math.PI / 2, high: 0.5 }, { x: 0.62, z: 0.35, yaw: Math.PI / 2, high: 0.5 }] },
  sidelamp: { name: 'Side table and lamp', group: 'Bedroom', size: [0.44, 0.42, 1.0], cover: 'wood', lamp: { at: [0, 0.82, 0], power: 0.75, reach: 0.75 } },
  screen: { name: 'Slatted screen', group: 'Bedroom', size: [1.7, 0.1, 2.1], cover: 'wood' },
  coffee: { name: 'Round tables', group: 'Tables', size: [1.12, 0.76, 0.77], cover: 'table', top: { high: 0.4, free: [[-0.15, 0, 0.09, 0.25]] } },
  low: { name: 'Low table', group: 'Tables', size: [1.2, 0.62, 0.82], cover: 'table', top: { high: 0.36, free: [[-0.2, -0.27, 0.16, 0.27]] } },
  dining: { name: 'Dining table', group: 'Tables', size: [1.6, 0.92, 0.85], cover: 'table', top: { high: 0.75, free: [[-0.62, -0.25, -0.2, 0.25], [0.2, -0.25, 0.62, 0.25]] } },
  desk: { name: 'Desk', group: 'Tables', size: [1.25, 0.58, 1.12], cover: 'wood', top: { high: 0.75, free: [[-0.32, -0.04, 0.22, 0.26]] }, lamp: { at: [-0.42, 1.0, 0.06], power: 0.45, reach: 0.6 } },
  sideboard: { name: 'Sideboard', group: 'Storage', size: [1.6, 0.44, 1.16], cover: 'wood', top: { high: 0.69, free: [[-0.42, -0.19, -0.13, 0.19], [0.14, -0.19, 0.4, 0.19]] } },
  shelf: { name: 'Bookshelf', group: 'Storage', size: [1.3, 0.34, 1.96], cover: 'wood' },
  arc: { name: 'Arc lamp', group: 'Lamps', size: [1.5, 0.42, 2.06], cover: 'lamp', lamp: { at: [0.55, 1.62, 0], power: 0.95, reach: 1.15 } },
  lantern: { name: 'Paper lantern', group: 'Lamps', size: [0.42, 0.42, 1.36], cover: 'lamp', lamp: { at: [0, 0.98, 0], power: 0.7, reach: 1.0 } },
  pendant: { name: 'Hanging lamp', group: 'Lamps', on: 'high', from: 1.86, size: [0.62, 0.62, 0.94], cover: 'lamp', lamp: { at: [0, 1.78, 0], power: 0.95, reach: 1.1 } },
  rug: { name: 'Large rug', group: 'Rugs and plants', on: 'rug', size: [3.0, 2.0, 0.012], cover: 'rug' },
  roundrug: { name: 'Round rug', group: 'Rugs and plants', on: 'rug', size: [2.0, 2.0, 0.012], cover: 'rug' },
  olive: { name: 'Olive tree', group: 'Rugs and plants', size: [0.78, 0.78, 2.0], cover: 'pot' },
  leaves: { name: 'Broad-leaf plant', group: 'Rugs and plants', size: [0.6, 0.6, 1.15], cover: 'pot' },
  picture: { name: 'Tall picture', group: 'Walls', on: 'wall', size: [0.94, 0.05, 1.24], cover: 'art' },
  wide: { name: 'Wide picture', group: 'Walls', on: 'wall', size: [1.4, 0.05, 0.86], cover: 'art' },
  mirror: { name: 'Round mirror', group: 'Walls', on: 'wall', size: [0.8, 0.05, 0.8], cover: 'lamp' },
  ledge: { name: 'Wall shelf', group: 'Walls', on: 'wall', size: [1.1, 0.24, 0.42], cover: 'wood' },
  flowers: { name: 'Vase of flowers', group: 'Gifts', on: 'small', size: [0.24, 0.24, 0.42], cover: 'bloom' },
  sweets: { name: 'Box of sweets', group: 'Gifts', on: 'small', size: [0.24, 0.22, 0.1], cover: 'box' },
  candle: { name: 'Scented candle', group: 'Gifts', on: 'small', size: [0.14, 0.14, 0.14], cover: 'jar' },
  cactus: { name: 'Little cactus', group: 'Gifts', on: 'small', size: [0.14, 0.14, 0.22], cover: 'pot' },
};
export const GROUPS = [...new Set(Object.values(PIECES).map((p) => p.group))];

export const WALLS = [['Chalk', '#ddd4c5'], ['Clay', '#cdb29c'], ['Sage', '#a3a88f'], ['Deep green', '#3f5148'], ['Oak panels', '#a87d52']];
export const FLOORS = [['Oak planks', 0.5], ['Oak herringbone', 0.55], ['Dark walnut', 0.8], ['Polished concrete', 1]]; // and how much they shine
export const LIGHTS = ['evening', 'day'];
