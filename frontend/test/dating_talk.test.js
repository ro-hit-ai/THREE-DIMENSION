// The words around a match (src/dating/talk.js, docs/DATING_MATCHES.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countNews, fitText, homeInvitation, invitation, invitedHome, invitedTo, openers, timeText, turnOf, dateNow, theirInvitation } from '../src/dating/talk.js';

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

test('an invitation home is another one, and only its own sentence counts', () => {
  assert.equal(invitedHome(homeInvitation('k7p 2qx')), 'K7P2QX'); assert.equal(invitedTo(homeInvitation('K7P2QX')), null); assert.equal(invitedHome(invitation('K7P2QX')), null);
  for (const t of ['come over to my place? The code is 111 OOO.', 'come over to my place?', null]) assert.equal(invitedHome(t), null, String(t));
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

test('five a day, then the others behind Show more', () => {
  const suggestions = ['a', 'b', 'c'].map((id) => ({ id }));
  assert.deepEqual(turnOf({ suggestions, today: 2, wildcard: 'b' }), { person: { id: 'a' }, left: 1, wildcard: false, hidden: 1 });
  assert.deepEqual(turnOf({ suggestions: suggestions.slice(1), today: 1, wildcard: 'b' }), { person: { id: 'b' }, left: 0, wildcard: true, hidden: 1 });
  assert.deepEqual(turnOf({ suggestions, today: 0, wildcard: null }), { person: null, left: 0, wildcard: false, hidden: 3 });
  assert.deepEqual(turnOf({ suggestions, today: 0, wildcard: null }, true), { person: { id: 'a' }, left: 2, wildcard: false, hidden: 0 });
  assert.deepEqual(turnOf({ suggestions: [], today: 0, wildcard: null }), { person: null, left: 0, wildcard: false, hidden: 0 });
  assert.equal(turnOf({ suggestions }).left, 2, 'an older backend: everyone, as before');
});
test('whose invitation counts: the newest of theirs that is not over, and when both ask at once the one that was written first', () => {
  const now = Date.now(), m = (id, mine, code, ago = 5000) => ({ id, mine, at: new Date(now - ago).toISOString(), text: dateNow(code, 'beach') }), code = (x) => x?.code ?? null, day = 15 * 60000;
  assert.deepEqual(theirInvitation([m(1, false, 'ABC234'), { id: 2, mine: false, at: new Date(now).toISOString(), text: 'Hello' }], day, { now }), { code: 'ABC234', place: 'beach' });
  assert.equal(theirInvitation([m(1, false, 'ABC234', day + 1000), m(2, true, 'DEF567')], day, { now }), null); assert.equal(code(theirInvitation([m(1, false, 'ABC234'), m(2, false, 'DEF567')], day, { now, not: ['DEF567'] })), 'ABC234');
  const both = [m(1, true, 'ABC234'), m(2, false, 'DEF567')], theirs = both.map((x) => ({ ...x, mine: !x.mine })); assert.equal(theirInvitation(both, 60000, { now, before: 'ABC234' }), null, 'ours came first: they come to us'); assert.equal(code(theirInvitation(theirs, 60000, { now, before: 'DEF567' })), 'ABC234');
});
