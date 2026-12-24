import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_SAY, SAMPLE, addPicture, chunks, layout, pointsAt, readSlides } from '../src/present/slides.js';
import { wrap } from '../src/present/screen.js';

test('an empty line begins a slide; title, points, picture and words are told apart', () => {
  const s = readSlides('# Our shop\n- Open daily\n1. Cheap\n[picture: a b.jpg]\nWe open on Monday.\nCome in!\n\n---\n\nJust one sentence. And another.\n\nThe plan\nIt is good.');
  assert.equal(s.length, 3);
  assert.deepEqual(s[0], { title: 'Our shop', points: ['Open daily', 'Cheap'], picture: 'a b.jpg', statement: null, say: 'We open on Monday. Come in!', spoken: 0 });
  assert.equal(s[1].statement, 'Just one sentence.'); assert.equal(s[1].say, 'Just one sentence. And another.');
  assert.equal(s[2].title, 'The plan', 'a short first line without a full stop is a heading');
  assert.deepEqual(readSlides(' \n\n'), []); assert.deepEqual(readSlides(undefined), []); assert.equal(readSlides(SAMPLE).length, 3);
});

test('a slide without words reads out its title and points, each point shown as it is said', () => {
  const [s] = readSlides('# Fruit\n- Apples\n- Pears\n- Plums'); assert.equal(s.say, 'Fruit. Apples. Pears. Plums.'); assert.equal(s.spoken, 3);
  assert.equal(pointsAt(s, 0), 0); assert.equal(pointsAt(s, 1), 3); let last = 0; for (let t = 0; t <= 1; t += 0.05) { const n = pointsAt(s, t); assert.ok(n >= last && n <= 3); last = n; }
  const [w] = readSlides('# Fruit\n- Apples\n- Pears\nI like fruit a lot.'); assert.equal(pointsAt(w, 0), 1); assert.equal(pointsAt(w, 0.6), 2);
  assert.equal(pointsAt(readSlides('Hello there.')[0], 0.5), 0); assert.equal(readSlides('[picture: x.png]')[0].say, '');
});

test('long words are cut between sentences into pieces the backend takes, and none are lost', () => {
  const text = Array.from({ length: 60 }, (_, i) => `This is sentence number ${i} of a long talk.`).join(' '), c = chunks(text);
  assert.ok(c.length > 1 && c.every((x) => x.length <= MAX_SAY)); assert.equal(c.join(' '), text);
  assert.ok(chunks('word '.repeat(500)).every((x) => x.length <= MAX_SAY)); assert.deepEqual(chunks(''), []);
});

test('a picture goes into the slide at the cursor, or on a new one when it has a picture', () => {
  const t = addPicture('# One\n- a\n\n# Two', 'p.jpg', 2); assert.deepEqual(readSlides(t).map((s) => s.picture), ['p.jpg', null]); assert.equal(readSlides(t)[0].title, 'One');
  assert.deepEqual(readSlides(addPicture(t, 'q.jpg', 2)).map((s) => s.picture), ['p.jpg', null, 'q.jpg']); assert.equal(readSlides(addPicture('', 'q.jpg'))[0].picture, 'q.jpg');
});

test('avatar and screen are inside the picture and apart, wide and tall', () => {
  const tan = Math.tan(Math.PI / 9);
  for (const aspect of [16 / 9, 1.3, 1.16, 1.05, 1, 9 / 16, 0.5]) for (const h of [0.85, 1, 1.15]) {
    const l = layout(aspect, h), side = tan * l.far * aspect, up = tan * l.far, s = l.screen;
    assert.ok(Math.abs(s.x) + s.width / 2 - Math.abs(l.look[0]) <= side + 0.02, `sides at ${aspect}`); assert.ok(s.y + (s.width * 9) / 32 <= l.look[1] + up + 0.02, `top at ${aspect}`);
    assert.equal(l.wide, aspect > 1);
    if (l.wide) assert.ok(s.x - s.width / 2 > l.avatar.x + 0.4); else assert.ok(s.y - (s.width * 9) / 32 > 1.85 * h, 'above the head');
  }
});

test('lines break between words', () => { assert.deepEqual(wrap('one two three', 7, (t) => t.length), ['one two', 'three']); assert.deepEqual(wrap('', 5, (t) => t.length), []); });
