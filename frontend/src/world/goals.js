// Where a car ride can go (docs/WORLD.md): places in the town one can drive to, oneself or by autopilot, and go in. No DOM and no three.js.
// x, z: on the road, where the car stops (roads.js). at: the middle of what stands there, and yaw: which way its front looks (places/streets.js). scene: the place one is in then (places/index.js).
// to: how one says where one goes, when it is not "to the …". door: one waits outside until both have said whose place it is (visit.js).

export const GOALS = {
  beach: { name: 'the beach', sign: 'beach', scene: 'beach', x: 44, z: 0, at: [56, 0], yaw: -Math.PI / 2 },
  mountains: { name: 'the mountains', sign: 'mountains', scene: 'mountains', x: -44, z: 0, at: [-56, 0], yaw: Math.PI / 2 },
  hotel: { name: 'the hotel’s rooftop', sign: 'city', scene: 'rooftop', x: 0, z: 44, at: [0, 57], yaw: Math.PI },
  cafe: { name: 'the café', sign: 'candle', scene: 'cafe', x: -12, z: 0, at: [-12, 12], yaw: Math.PI },
  home: { name: 'home', sign: 'home', scene: 'visit', x: 24, z: 0, at: [24, -12], yaw: 0, to: 'home', door: true },
  club: { name: 'the dance club', sign: 'music', scene: 'disco', x: 0, z: -44, at: [0, -57], yaw: 0 },
};
/** 'to the beach', 'home'. */
export const toGoal = (g) => g.to ?? `to ${g.name}`;
