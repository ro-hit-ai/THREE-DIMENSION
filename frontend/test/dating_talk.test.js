// The words around a match (src/dating/talk.js, docs/DATING_MATCHES.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countNews, fitText, invitation, invitedTo, openers, timeText } from '../src/dating/talk.js';

test('ideas for a first message come from what both like, and there are always some', () => {
  const label = (id) => ({ poetry: 'Poetry' })[id] ?? id;
  assert.deepEqual(openers({ shared_interests: ['trekking', 'poetry'] }, label, 2), ['Which trek is next on your list?', 'You like poetry too! How did that start?']);
  assert.equal(openers({ shared_interests: [] }, label).length, 3);
});

test('an invitation carries the room code; other messages never get a Join button', () => {
  assert.equal(invitedTo(invitation('K7P2QX')), 'K7P2QX');
  assert.equal(invitedTo(invitation('k7p 2qx')), 'K7P2QX');
  for (const t of ['Would you like an avatar date?', 'K7P 2QX', 'avatar date with me? The code is 111 OOO.', '', null]) assert.equal(invitedTo(t), null, String(t));
});

test('the fit in words', () => {
  assert.equal(fitText(85), '85% fit'); assert.equal(fitText(0), '0% fit'); assert.match(fitText(null), /Too few/);
});

test('what is new: unread messages, and a match not opened yet', () => {
  assert.equal(countNews([{ id: 'a', unread: 2, last: {} }, { id: 'b', unread: 0, last: null }, { id: 'c', unread: 0, last: {} }, { id: 'd', unread: 0, last: null }], ['d']), 3);
});

test('a time today, a day otherwise', () => {
  const now = new Date(2026, 11, 24, 15, 0);
  assert.match(timeText(new Date(2026, 11, 24, 9, 5).toISOString(), now), /\d/);
  assert.match(timeText(new Date(2026, 11, 20, 9, 5).toISOString(), now), /20/);
  assert.equal(timeText('nonsense', now), '');
});
