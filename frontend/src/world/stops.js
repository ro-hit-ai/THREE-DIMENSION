// Where a car ride goes (docs/WORLD.md): eight stops one after the other, and at each something to talk about, so that nobody just drives in circles. The driver's page says how
// many were reached (ride.js), so both see the same stop and the same question. No DOM and no three.js.
import { turnTo } from './lobby.js';

/** x, z: on the road (roads.js); the first is straight ahead of where the car starts. */
export const STOPS = [
  { name: 'the crossing', x: 0, z: 0 }, { name: 'the park gate', x: 24, z: 0 }, { name: 'the corner by the trees', x: 39.9, z: 39.9 }, { name: 'the pond', x: 20, z: 44 },
  { name: 'the far end', x: -12, z: 44 }, { name: 'the west houses', x: -44, z: 8 }, { name: 'the quiet corner', x: -39.9, z: -39.9 }, { name: 'home again', x: 0, z: -40 },
];
export const REACH = 5.5; // metres from its middle
/** One for each stop, then on with the next: light, for people who may have just met. */
export const ASKS = [
  'Which song has to be on every road trip?', 'Window down or music up?', 'Where would you drive if you had the whole weekend?', 'What is the best thing you ate this month?',
  'Mountains or the sea, and why?', 'What did you want to be when you were ten?', 'What is a small thing that made you smile this week?', 'Who would you want in the back seat?',
  'What is your guilty-pleasure film?', 'Which place should everyone see once?', 'Tea stop or coffee stop?', 'What are you surprisingly good at?',
  'Early start or late start?', 'What is the longest trip you ever made?', 'Which snack never gets shared?', 'What would you name this car?',
];
export const stopAt = (n) => STOPS[n % STOPS.length];
export const askAt = (n) => ASKS[(n - 1) % ASKS.length]; // n: how many were reached, from 1
/** How far the next one is, and which way from where the car looks: '↑' ahead, '←', '→' or '↓'. */
export function toStop(car, n) {
  const s = stopAt(n), dx = s.x - car.x, dz = s.z - car.z, a = turnTo(car.yaw, Math.atan2(dx, dz));
  return { far: Math.hypot(dx, dz), way: Math.abs(a) < 0.5 ? '↑' : Math.abs(a) > 2.5 ? '↓' : a > 0 ? '←' : '→' };
}
