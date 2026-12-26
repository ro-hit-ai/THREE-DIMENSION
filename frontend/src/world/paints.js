// The cars and their paints (docs/WORLD.md). Whoever drives chooses; both see it. The choice stays in this browser for the next ride.
export const PAINTS = {
  cherry: ['Cherry red', '#d6463c'], pearl: ['Pearl white', '#ebe7dd'], midnight: ['Midnight black', '#1f2028'], silver: ['Silver', '#a4a9b4'], navy: ['Deep blue', '#25457f'],
  sky: ['Sky blue', '#69a9d6'], forest: ['Forest green', '#1f5a41'], sun: ['Sun yellow', '#e6b432'], copper: ['Copper', '#a85f35'], plum: ['Plum', '#6b2f57'],
};
/** The cars: our own (places/carModels.js), never a real maker's. */
export const CARS = { classic: 'Classic', sport: 'Sport', luxury: 'Luxury', offroad: 'Off-road' };
export const FIRST = 'cherry', FIRST_CAR = 'classic', KEY = 'car-paint', CAR_KEY = 'car-model';
const known = (all, k) => (typeof k === 'string' && Object.hasOwn(all, k) ? k : null), kept = (storage, key) => { try { return storage.getItem(key); } catch { return null; } }, keep = (storage, key, k) => { try { storage.setItem(key, k); } catch { /* for this ride only */ } };
export const paintOf = (k) => known(PAINTS, k), carOf = (k) => known(CARS, k);
/** What was chosen last time. A browser that keeps nothing gets the first. */
export const savedPaint = (storage) => paintOf(kept(storage, KEY)) ?? FIRST, savedCar = (storage) => carOf(kept(storage, CAR_KEY)) ?? FIRST_CAR;
export const savePaint = (storage, k) => keep(storage, KEY, k), saveCar = (storage, k) => keep(storage, CAR_KEY, k);
