// Where a car ride goes (docs/WORLD.md): eight stops one after the other, and at each something to talk about, so that nobody just drives in circles. The driver's page says how
// many were reached (ride.js), so both see the same stop and the same question. No DOM and no three.js.
import { turnTo } from './lobby.js';
import { along, lengthOf, routeTo } from './roads.js';

/** x, z: on the road (roads.js); the first is straight ahead of where the car starts. */
export const STOPS = [
  { name: 'the crossing', x: 0, z: 0 }, { name: 'the park gate', x: 24, z: 0 }, { name: 'the big trees', x: 39.9, z: 39.9 }, { name: 'the pond', x: 20, z: 44 },
  { name: 'the far end', x: -12, z: 44 }, { name: 'the west houses', x: -44, z: 8 }, { name: 'the quiet corner', x: -39.9, z: -39.9 }, { name: 'home again', x: 0, z: -40 },
];
export const REACH = 7; // metres from its middle: the whole width of the road, and a corner that is cut
/** One for each stop, then on with the next: light, for people who may have just met. */
export const ASKS = [
  'Which song has to be on every road trip?', 'Window down or music up?', 'Where would you drive if you had the whole weekend?', 'What is the best thing you ate this month?',
  'Mountains or the sea, and why?', 'What did you want to be when you were ten?', 'What is a small thing that made you smile this week?', 'Who would you want in the back seat?',
  'What is your guilty-pleasure film?', 'Which place should everyone see once?', 'Tea stop or coffee stop?', 'What are you surprisingly good at?',
  'Early start or late start?', 'What is the longest trip you ever made?', 'Which snack never gets shared?', 'What would you name this car?',
];
export const stopAt = (n) => STOPS[n % STOPS.length];
export const askAt = (n) => ASKS[(n - 1) % ASKS.length]; // n: how many were reached, from 1
/** Whether the car is there. */
export const atStop = (car, n) => Math.hypot(stopAt(n).x - car.x, stopAt(n).z - car.z) < REACH;
const LOOK = 16; // metres ahead: a turn is shown before one is at the corner
/** The way to the next one along the roads: its points, how far it is, and where to go now as seen from the driver's seat: '↑' ahead, '←', '→' or '↓'. */
export const toStop = (car, n) => wayTo(car, stopAt(n));
export function wayTo(car, { x, z }, turn, way = routeTo(car, [x, z], turn)) {
  const next = along(way, LOOK), a = turnTo(car.yaw, Math.atan2(next.x - car.x, next.z - car.z));
  return { points: way, far: lengthOf(way), way: Math.abs(a) < 0.45 ? '↑' : Math.abs(a) > 2.4 ? '↓' : a > 0 ? '←' : '→' };
}
