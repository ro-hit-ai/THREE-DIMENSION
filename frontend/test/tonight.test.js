// The person of tonight (dating/tonight.js): who comes first, the sentence on why, and the hours one can pick.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
register('data:text/javascript,export async function load(u,c,n){return u.endsWith(".css")?{format:"module",source:"",shortCircuit:true}:n(u,c)}', import.meta.url);
const { PLACES, halfHours, inLine, whyText } = await import('../src/dating/tonight.js');

const c = (o) => ({ id: '1', shared_interests: [], shared_languages: [], distance_km: null, fit: null, ...o }), WORDS = { live_music: 'Live music', tea: 'Tea', travel: 'Travel', chess: 'Chess', hi: 'Hindi', en: 'English' }, label = (list, id) => WORDS[id] ?? id, why = (o) => whyText(c(o), label);
test('why: only what is known, as one sentence', () => {
  assert.equal(why({ shared_interests: ['tea'] }), 'You both like tea.'); assert.equal(why({ shared_interests: ['tea', 'live_music'], distance_km: 4 }), 'You both like tea and live music, and live about 4 km apart.');
  assert.equal(why({ shared_interests: ['tea', 'live_music', 'travel', 'chess'], distance_km: 800 }), 'You both like tea, live music and travel.'); assert.equal(why({ shared_interests: ['tea'], distance_km: 0 }), 'You both like tea and live in the same city.');
  assert.equal(why({ fit: 82, distance_km: 3 }), 'Your answers go together: a 82% fit.'.replace('a 82', 'an 82')); assert.equal(why({ fit: 71 }), 'Your answers go together: a 71% fit.'); assert.equal(why({ fit: 30, distance_km: 12 }), 'You live about 12 km apart.');
  assert.equal(why({ fit: 30, shared_languages: ['hi', 'en'] }), 'You both speak Hindi and English.'); assert.equal(why({}), '');
});
test('in line: friends who are around, then who suits us, then the other friends; whoever was put aside is left out', () => {
  const data = { matches: [c({ id: 'far' }), c({ id: 'here' })], suggestions: [c({ id: 'a' }), c({ id: 'b' })] }, ids = (o) => inLine(data, o).map((x) => x.c.id);
  assert.deepEqual(ids({ around: (id) => id === 'here' }), ['here', 'a', 'b', 'far']); assert.deepEqual(ids({ skipped: ['a', 'far'] }), ['b', 'here']); assert.deepEqual(inLine(data, { around: (id) => id === 'here' }).map((x) => [x.known, x.here]), [[true, true], [false, false], [false, false], [true, false]]);
});
test('whoever said yes to our asking comes before everybody, and not before they did', () => {
  const data = { matches: [c({ id: 'far' }), c({ id: 'here' })], suggestions: [c({ id: 'a' })] }, line = (o) => inLine(data, { around: (id) => id === 'here', ...o });
  assert.deepEqual(line({ asked: ['far', 'waiting'] }).map((x) => [x.c.id, !!x.yes]), [['far', true], ['here', false], ['a', false]]); assert.deepEqual(line({ asked: ['far'], skipped: ['far'] }).map((x) => x.c.id), ['here', 'a']);
});
test('the half hours: none that is over or about to begin, none tonight after eleven, all of them tomorrow', () => {
  const at = (h, m = 0) => new Date(2026, 11, 31, h, m), text = (d, n) => halfHours(d, n).map((t) => `${t.getHours()}:${t.getMinutes()}`);
  assert.equal(text('tonight', at(9))[0], '17:0'); assert.equal(text('tonight', at(19, 5))[0], '19:30'); assert.equal(text('tonight', at(19, 15))[0], '20:0'); assert.deepEqual(text('tonight', at(23, 5)), ['23:30']); assert.deepEqual(text('tonight', at(23, 20)), []);
  const t = halfHours('tomorrow', at(23, 50)); assert.equal(t.length, 14); assert.deepEqual([t[0].getFullYear(), t[0].getMonth(), t[0].getDate(), t[0].getHours()], [2027, 0, 1, 17]); assert.ok(t.every((d) => d.getMinutes() % 30 === 0));
});
test('three places, each with its picture; Block and Report are on the screen', () => {
  assert.deepEqual(PLACES.map(([id]) => id), ['cafe', 'beach', 'rooftop']); for (const [id] of PLACES) assert.ok(existsSync(new URL(`../public/ui/date-${id}.webp`, import.meta.url)));
  const src = readFileSync(new URL('../src/dating/tonight.js', import.meta.url), 'utf8'); assert.match(src, /'tonight-safety' \}, block, report/); assert.doesNotMatch(src, /\p{Extended_Pictographic}/u);
});

test('who signs up from Tonight has the body and hair made ready, as from the panel', () => {
  const src = readFileSync(new URL('../src/dating/panel.js', import.meta.url), 'utf8');
  assert.match(src, /function signUp\(\) \{[^\n]*guide\.open\(begun\);[^\n]*ahead\?\.\(\)/); assert.match(src, /join\(back\) \{[^\n]*signUp\(\)/); assert.equal(src.match(/guide\.open\(begun\)/g).length, 1);
});
