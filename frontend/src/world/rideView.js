// The car ride for two on the stage (docs/WORLD.md): the car, both in their seats, the streets moving under them, and the camera behind, or
// in one's own seat looking out through the windscreen (the driver sees the steering wheel and their hands on it). The big screen on the
// dashboard shows what world/carScreen.js gives it. Our avatar stays in
// the middle, as on the square, so its light and shadow need nothing new. The rules are in ride.js; the car is places/car.js, the streets places/streets.js.
import * as THREE from 'three';
import { warm } from '../places/ahead.js';
import { CAR, SCREEN, carInSteps, createCar } from '../places/car.js';
import { FIRST, FIRST_CAR, PAINTS } from './paints.js';
import { createRide } from './ride.js';
import { turnTo } from './lobby.js';
import { sitPose } from '../avatar/sit.js';
import { LANE, START, along, leftOf, lengthOf, onRoad } from './roads.js';

const UP = new THREE.Vector3(0, 1, 0), ARROWS = 4, EVERY = 5, NEAR = 6;
/** How high the eyes are of someone sitting in the car, over the stage's floor (our avatar's seat is at the middle of the stage). */
const SEAT_EYE = (a) => 1.686 * a.viewScale + sitPose(CAR.sit, a.viewScale).rootY;
/** The camera's height of view from a car seat: 62 degrees, and more on a narrow screen so that about 69 degrees show across: the wheel, both hands and the big screen. */
export const frontFov = (aspect) => Math.min(114, Math.max(62, (2 * Math.atan(Math.tan((34.5 * Math.PI) / 180) / Math.max(0.3, aspect)) * 180) / Math.PI));
const DOWN = Math.atan(1.25 / 6), EDGE = 0.95; // how far one looks down from a car seat; how near the edge of the picture (1) the big screen may come
/**
 * How far one looks to the side from a car seat (radians, towards the middle of the car), so that the whole big screen is in the picture: nothing on a
 * wide window, a little on a phone. eye: how high (over the car's floor) and how far ahead of the middle of the car the eyes are, and how far beside it.
 */
export function frontTurn(aspect, { y, z, x }) {
  const across = Math.tan((frontFov(aspect) * Math.PI) / 360) * aspect, far = Math.abs(x) + SCREEN.w / 2 + 0.012; // 0.012: its frame
  const out = (turn) => Math.max(...[-1, 1].map((e) => { const up = SCREEN.y + (e * SCREEN.h) / 2 - y, on = SCREEN.z - z, side = far * Math.cos(turn) - on * Math.sin(turn), ahead = on * Math.cos(turn) + far * Math.sin(turn); return side / ((ahead * Math.cos(DOWN) - up * Math.sin(DOWN)) * across); }));
  let turn = 0; while (turn < 0.5 && out(turn) > EDGE) turn += 0.005; return turn;
} // arrows on the road: how many, how far apart, and how far ahead of the car they begin (metres)

/** @param remote rooms/remote.js: the other one's avatar; ground () -> the streets' group, or null while they are not up */
export function createRideView({ stage, remote, ground, getAvatar, send, onChange, onStop = () => {}, ahead = null, paint = () => FIRST, model = () => FIRST_CAR }) {
  let mid = null, out = false; // the two are in a place (goals.js) and the car waits outside
  let front = false, screenShows = null; const shownOn = new Map(); // looking out from one's own seat; what the screen shows (a texture, or null), and on which car it is
  let mark = null, arrows = null, age = 0, car = null, making = {}, ride = null, looked = 0, seen = false, sat = null; // each car is made once and kept (garage); making: those on the way, by name
  const garage = {}, painted = new Map(), begun = (k) => { if (!garage[k] && ahead) making[k] ??= ahead.start(carInSteps({ model: k }), (c) => warm(stage, c.group)); }, got = (k) => { garage[k] ??= making[k]?.take() ?? createCar({ model: k }); delete making[k]; return garage[k]; };
  /** Another car under the two: the old one stays until the new one is made. */
  function dress() {
    const k = ride.model; if (car.model !== k) { begun(k); if (garage[k] || !ahead || making[k].ready) { car.group.removeFromParent(); car = got(k); stage.scene.add(car.group); } }
    if (painted.get(car) !== ride.paint) { painted.set(car, ride.paint); car.paint(PAINTS[ride.paint][1]); }
    if (car.screen && shownOn.get(car) !== screenShows) { car.screen.set(screenShows); shownOn.set(car, screenShows); }
  }
  const at = (seat, c) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw); return [c.x + seat.x * k + seat.z * s, c.z - seat.x * s + seat.z * k]; };
  const place = (id) => { const c = ride.car, mine = at(car.seats[ride.driving ? 0 : 1], c), them = at(car.seats[ride.driving ? 1 : 0], c); return id === 'me' ? { x: 0, z: 0, yaw: c.yaw, ahead: ride.driving } : { x: them[0] - mine[0], z: them[1] - mine[1], yaw: c.yaw, ahead: !ride.driving }; };
  /** The middle of the car between the two, as it stands on the stage. */
  const middle = (z = 0.1) => { const m = at(car.seats[ride.driving ? 0 : 1], ride.car), c = at({ x: 0, z }, ride.car); return new THREE.Vector3(c[0] - m[0], 0.72, c[1] - m[1]); };
  /** The next stop: a ring on the road and a light over it. */
  function goal(g, dt) {
    if (!mark) {
      const lit = (geometry, opacity) => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
      const ring = lit(new THREE.RingGeometry(2.3, 2.9, 40).rotateX(-Math.PI / 2), 0.85), beam = lit(new THREE.CylinderGeometry(1.1, 1.6, 14, 24, 1, true), 0.16); ring.position.y = 0.06; beam.position.y = 7; mark = new THREE.Group(); mark.name = 'next stop'; mark.add(ring, beam);
      const chevron = new THREE.Shape([[-0.75, -0.55], [0, 0.2], [0.75, -0.55], [0.75, -0.05], [0, 0.7], [-0.75, -0.05]].map(([x, y]) => new THREE.Vector2(x, y))), flat = new THREE.ShapeGeometry(chevron).rotateX(Math.PI / 2); // its point to +z
      arrows = new THREE.Group(); arrows.name = 'the way'; for (let i = 0; i < ARROWS; i++) { const a = lit(flat, 0.5); a.position.y = 0.05; arrows.add(a); }
    }
    if (mark.parent !== g) g.add(mark, arrows);
    // they lie still on the road, counted back from the stop, and go out one after the other as the car comes to them
    const { points } = ride.way(), all = lengthOf(points), first = Math.floor((all - NEAR) / EVERY);
    arrows.children.forEach((a, i) => { const back = (first - i) * EVERY; a.visible = back > 2; if (!a.visible) return; const p = along(points, all - back), [lx, lz] = leftOf(p.yaw); a.position.x = p.x + lx * LANE; a.position.z = p.z + lz * LANE; a.rotation.y = p.yaw; });
    age += dt; const s = ride.target; mark.position.set(s.x, 0, s.z); mark.children[0].scale.setScalar(1 + 0.06 * Math.sin(age * 3));
  }
  /** The car stands beside the panel, or over it on a phone. */
  function aside() { const { clientWidth: w, clientHeight: h } = stage.renderer.domElement; stage.standAt(w < h * 0.8 ? { x: 0, y: 0.02 } : { x: w < 1200 ? 0.17 : 0.1 }); }
  /**
   * From one's own seat: the eyes a hand ahead of where they are, so one's own head is behind the camera, looking down the road a little,
   * as wide as a person sees from a car seat (frontFov), and on a phone a little towards the middle of the car (frontTurn), so the steering wheel,
   * the hands on it and the whole screen show under the road.
   */
  let fovWas = null;
  function fromSeat() {
    const { camera, controls } = stage, me = getAvatar(), yaw = ride.car.yaw, ahead = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const eye = new THREE.Vector3(0, SEAT_EYE(me) - 0.06, 0).addScaledVector(ahead, 0.13), seat = car.seats[ride.driving ? 0 : 1]; // a little lower than the avatar's eyes: through the windscreen, not over it
    fovWas ??= camera.fov; const fov = frontFov(camera.aspect); if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.position.copy(eye); ahead.applyAxisAngle(UP, -Math.sign(seat.x) * frontTurn(camera.aspect, { x: seat.x, y: eye.y + CAR.floor, z: seat.z + 0.13 })); controls.target.copy(eye).addScaledVector(ahead, 6).add(new THREE.Vector3(0, -1.25, 0)); camera.lookAt(controls.target);
  }
  function fovBack() { if (fovWas == null) return; stage.camera.fov = fovWas; stage.camera.updateProjectionMatrix(); fovWas = null; }
  function behind() {
    const { camera, controls } = stage, tall = camera.aspect < 0.8; controls.minDistance = 2.2; controls.maxDistance = 11;
    looked = ride.car.yaw; controls.target.copy(middle()); camera.position.set(0.5, tall ? 1.75 : 1.95, tall ? -7.4 : -5.2).applyAxisAngle(UP, looked).add(controls.target); controls.update();
  }
  return {
    get on() { return !!ride && !out; },
    get ride() { return ride; },
    /** The car is built while the two still choose where to go. */
    prepare() { begun(model()); },
    /** In a place the stage is as on a walk; the ride itself goes on being told (ride.js). Back in the car the streets are there again. */
    inside(on) {
      if (!ride || on === out) return; out = on; seen = false; mid = null;
      if (on) { stage.controls.enabled = true; fovBack(); mark?.removeFromParent(); arrows?.removeFromParent(); mark = arrows = null; stage.standAt(null); car.group.removeFromParent(); remote.ride(null); const a = getAvatar(); a.setSit?.(null); a.setLookAt?.(null); a.object3d.rotation.y = 0; sat = null; }
      else { car.group.visible = false; stage.scene.add(car.group); remote.ride(place); aside(); stage.controls.enabled = !front; }
    },
    begin(first) { out = false; mid = null; const k = first ? model() : FIRST_CAR; car = got(k); ride = createRide({ send, first, start: START, onRoad, paint: first ? paint() : FIRST, model: k, onChange, onStop }); seen = false; car.group.visible = false; stage.scene.add(car.group); remote.ride(place); aside(); },
    end() { front = false; fovBack(); stage.controls.enabled = true; if (!ride) return; if (out) { ride = null; out = false; return; } ride = null; mark?.removeFromParent(); arrows?.removeFromParent(); stage.standAt(null); car.group.removeFromParent(); remote.ride(null); const a = getAvatar(); a.setSit?.(null); a.setLookAt?.(null); a.object3d.rotation.y = 0; },
    /** Every frame, before our avatar's update. theirs: their avatar, or null. */
    tick(dt, push, theirs) {
      if (out) { ride?.tick(dt); return; }
      const g = ground(); if (!ride || !g) return;
      // mid: from the frame before, for the seats change between two frames, too, when the other page gives us the wheel
      const old = mid ?? middle(); ride.tick(dt, push); if (!ride || out) return; goal(g, dt); // in that moment they may have gone into a place: the stage is no longer the car's
      dress(); const c = ride.car, mine = at(car.seats[ride.driving ? 0 : 1], c), me = getAvatar();
      g.position.set(-mine[0], -car.floor, -mine[1]); car.group.position.set(c.x - mine[0], -car.floor, c.z - mine[1]); car.group.rotation.y = c.yaw; car.group.visible = true;
      car.steer(c.steer); car.roll(c.rolled); me.object3d.rotation.y = c.yaw;
      me.setSit?.(CAR.sit, ride.driving ? c.steer : null); theirs?.setSit?.(CAR.sit, ride.driving ? null : c.steer, theirs !== sat); sat = theirs; // whoever gets in is sitting at once, not sinking into the seat
      if (!seen && !stage.gliding) { seen = true; behind(); mid = middle(); const shade = g.getObjectByName('shadow'); if (shade) shade.visible = false; return; } // the car has its own shadow: two people sitting on nothing would lie on the road
      if (front) { fromSeat(); mid = middle(); return; }
      const { camera, controls } = stage, turn = turnTo(looked, c.yaw) * (1 - Math.exp(-2.6 * dt)); looked += turn; // the camera swings round behind the car, and one can still look about
      camera.position.sub(controls.target).applyAxisAngle(UP, turn); mid = middle(); controls.target.add(mid.clone().sub(old)); camera.position.add(controls.target);
    },
    /** Puts a camera in front of the two, for the selfie, and takes the windscreen out of the way; plain(false) puts it back. */
    aim(cam) { const m = middle(-0.28), y = 0.94; cam.position.set(0.2, y + 0.45, 2.55).applyAxisAngle(UP, ride.car.yaw).add(new THREE.Vector3(m.x, 0, m.z)); cam.lookAt(m.x, y, m.z); car.windscreen(false); },
    /** How high the eyes of someone are who sits in the car. */
    eyes: (a) => 1.686 * a.viewScale + sitPose(CAR.sit, a.viewScale).rootY,
    plain(on) { car?.windscreen(!on); },
    /** Looking out from one's own seat (true) or from behind the car (false). */
    get front() { return front; },
    /** Where the big screen's four corners are in the picture, from -1 to 1 both ways (for the checks): further out than that is cut off. */
    get screenCorners() { const o = car?.screen?.picture; if (!o) return null; o.updateWorldMatrix(true, false); stage.camera.updateMatrixWorld(); return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => { const p = new THREE.Vector3((a * SCREEN.w) / 2, (b * SCREEN.h) / 2, 0).applyMatrix4(o.matrixWorld).project(stage.camera); return [p.x, p.y]; }); },
    look(on) {
      on = !!on; if (on === front) return; front = on; const { controls } = stage; controls.enabled = !on;
      if (!ride || out) return;
      if (on) { stage.standAt(null); fromSeat(); } else { fovBack(); aside(); behind(); }
    },
    /** What the screen on the dashboard shows: a texture (world/carScreen.js), or null for off. */
    screen(texture) { screenShows = texture ?? null; if (car?.screen) { car.screen.set(screenShows); shownOn.set(car, screenShows); } },
  };
}
