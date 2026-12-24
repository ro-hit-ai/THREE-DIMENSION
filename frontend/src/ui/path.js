// Where the first steps on the home screen are (home.js). Pure logic: no page, so it is tested in node.
const KEY = 'studioWelcomed'; // set when the steps are done or skipped: they are not shown by themselves again
export const STEPS = ['Choose', 'Dress', 'Talk'];

/** Where the first steps are. Pure: `storage` keeps only that they are over. */
export function createPath(storage) {
  let at = 0, over = false;
  const done = new Set();
  try { over = !!storage.getItem(KEY); } catch { /* a private window: shown each time */ }
  const finish = () => { over = true; try { storage.setItem(KEY, 'yes'); } catch { /* shown again next time */ } };
  return {
    get at() { return at; }, get over() { return over; }, /** All steps gone through: where to go now is shown. */ get arrived() { return at >= STEPS.length; },
    did(n) { done.add(n); }, isDone: (n) => done.has(n),
    go(n) { at = Math.max(0, Math.min(STEPS.length, n)); if (at >= STEPS.length) { try { storage.setItem(KEY, 'yes'); } catch { /* */ } } },
    finish, again() { at = 0; done.clear(); over = false; },
  };
}
