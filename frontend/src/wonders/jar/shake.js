// Whether the phone is shaken (docs/MEMORY_JAR.md): there and back a few times, hard. Walking, setting it down or turning it is no shake. No DOM.
const HARD = 9, TIMES = 4, WITHIN = 1.3, REST = 1.5; // m/s2 beside what pulls it down; changes of direction, in seconds; seconds until it can be shaken again
export function createShake() {
  let pull = null, last = 0, way = null, turns = [], quiet = -Infinity;
  return { /** x, y, z: m/s2, with gravity in it; t: seconds. -> true once for each shake */ read(x, y, z, t) {
    if (![x, y, z, t].every(Number.isFinite)) return false; if (!pull || t - last > 1) { pull = [x, y, z]; way = null; turns = []; } const k = 1 - Math.exp(-(t - last) / 0.6); last = t; pull = [x, y, z].map((v, i) => pull[i] + (v - pull[i]) * k); const d = [x, y, z].map((v, i) => v - pull[i]), l = Math.hypot(...d);
    if (l < HARD) return false; if (!way || d[0] * way[0] + d[1] * way[1] + d[2] * way[2] < 0) { way = d; turns.push(t); } turns = turns.filter((s) => t - s < WITHIN); if (turns.length < TIMES || t < quiet) return false; quiet = t + REST; turns = []; way = null; return true;
  } };
}
/** Listens to the phone. need: whether it must be asked for first (iPhones), which only a press can do. */
export function listenShake(on, w = globalThis) {
  const E = w.DeviceMotionEvent, shake = createShake(), hear = (e) => { const a = e.accelerationIncludingGravity; if (a && shake.read(a.x, a.y, a.z, performance.now() / 1000)) on(); }; let hearing = false;
  return { able: !!E && !!w.isSecureContext && (w.navigator?.maxTouchPoints ?? 0) > 0, need: typeof E?.requestPermission === 'function', get on() { return hearing; }, async start() { if (!this.able) return false; if (this.need && (await E.requestPermission().catch(() => 'denied')) !== 'granted') return false; if (!hearing) { hearing = true; w.addEventListener('devicemotion', hear); } return true; }, stop() { hearing = false; w.removeEventListener('devicemotion', hear); } };
}
