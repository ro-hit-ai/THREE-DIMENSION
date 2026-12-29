// The big screen in the car (src/world/carScreen.js) and the car's screen (src/places/car.js SCREEN): the maths, without a browser.
// tools/render-car.mjs checks the driver's view and the screen in one (.github/workflows/render-car.yml).
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOWS, W, H, fitInto, wayAhead } from '../src/world/carScreen.js';
import { CAR, SCREEN } from '../src/places/car.js';

test('a video is shown whole and centred on the 16 by 9 screen, whatever its shape', () => {
  assert.deepEqual(fitInto(3840, 2160), [0, 0, W, H], 'a 4K video fills it');
  const [x, y, w, h] = fitInto(1080, 1920); assert.ok(Math.abs(h - H) < 1e-9 && Math.abs(x - (W - w) / 2) < 1e-9 && y === 0, 'an upright one, with black at the sides');
  const [, y2, w2, h2] = fitInto(2400, 1000); assert.ok(Math.abs(w2 - W) < 1e-9 && Math.abs(y2 - (H - h2) / 2) < 1e-9, 'a wide one, with black above and below');
  assert.deepEqual(fitInto(0, 0), [0, 0, W, H]);
});

test('the map shows the way ahead from the car, its front up', () => {
  const ahead = wayAhead([{ x: 0, z: 10 }, { x: 5, z: 10 }], { x: 0, z: 0, yaw: 0 }); // the car looks down +z
  assert.ok(Math.abs(ahead[0][0]) < 1e-9 && Math.abs(ahead[0][1] - 10) < 1e-9, 'straight on is up');
  const turned = wayAhead([{ x: 10, z: 0 }], { x: 0, z: 0, yaw: Math.PI / 2 }); // looking down +x
  assert.ok(Math.abs(turned[0][1] - 10) < 1e-9 && Math.abs(turned[0][0]) < 1e-9, 'whichever way the car faces');
  const side = wayAhead([{ x: 3, z: 0 }], { x: 0, z: 0, yaw: 0 }); assert.ok(side[0][0] < 0, '+x is the car\'s left, drawn on the left');
});

test('the screen stands on the dashboard between the two, 16 by 9, below the eyes, in front of the steering wheel', () => {
  assert.ok(Math.abs(SCREEN.w / SCREEN.h - 16 / 9) < 0.01);
  assert.ok(Math.abs(SCREEN.y - SCREEN.h / 2 - 0.885) < 0.01, 'its foot on the dashboard\'s top');
  assert.ok(SCREEN.y + SCREEN.h / 2 < 1.15, 'its top under a sitting person\'s eyes, so the road shows over it');
  assert.ok(SCREEN.z > 0.44 && SCREEN.z < CAR.front, 'on the dashboard');
  assert.deepEqual(Object.keys(SHOWS), ['map', 'sea', 'beat', 'video']);
});

test('from a car seat the view is wide enough to see the road and, under it, the wheel and the screen, on a phone held upright too', async () => {
  const { frontFov } = await import('../src/world/rideView.js');
  assert.equal(frontFov(16 / 10), 62);
  const across = (fov, aspect) => (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * aspect) * 180) / Math.PI;
  for (const aspect of [0.46, 0.75, 1, 1.78]) assert.ok(across(frontFov(aspect), aspect) >= 63.9 || frontFov(aspect) === 105, `${aspect}: ${frontFov(aspect)}`);
  assert.ok(frontFov(0.1) <= 105);
});
