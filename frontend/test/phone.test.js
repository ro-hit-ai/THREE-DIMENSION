// The glass phone in the World (src/phone/): what it says in one line, and for whom it rings. How it looks is checked in a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { homeInvitation, invitation, storyInvitation } from '../src/dating/talk.js';
import { freshOf, invitationIn, shortOf, toRing } from '../src/phone/messages.js';

test('one line for each friend: short, whose words they are, and an invitation in plain words', () => {
  assert.equal(shortOf(null), 'You are friends now. Say hello.'); assert.equal(shortOf({ text: 'Hi\n there', mine: true }), 'You: Hi there');
  const long = shortOf({ text: 'a'.repeat(300), mine: false }); assert.equal(long.length, 70); assert.ok(long.endsWith('…'));
  assert.equal(shortOf({ text: storyInvitation('K7P2QX', 'The Last Circus'), mine: false }), 'Wants to play a story with you'); assert.equal(shortOf({ text: homeInvitation('K7P2QX'), mine: true }), 'You sent an invitation');
  assert.equal(invitationIn(invitation('K7P2QX')), 'wants to hang out with you'); assert.equal(invitationIn('the code is K7P 2QX'), null);
});
test('it rings once for each new message of somebody else, the newest first', () => {
  const f = (id, unread, at, mine = false) => ({ id, name: id, unread, last: { text: 'hi', mine, at } }), rung = new Map();
  const list = [f('a', 1, '2026-12-27T10:00:00Z'), f('b', 2, '2026-12-27T11:00:00Z'), f('c', 0, '2026-12-27T12:00:00Z'), f('d', 1, '2026-12-27T13:00:00Z', true), { id: 'e', unread: 0, last: null }];
  assert.equal(toRing(list, rung).id, 'b'); rung.set('b', list[1].last.at); assert.equal(toRing(list, rung).id, 'a'); rung.set('a', list[0].last.at); assert.equal(toRing(list, rung), null);
  list[1].last.at = '2026-12-27T14:00:00Z'; assert.equal(toRing(list, rung).id, 'b');
});
test('a message is shown once, also when it comes twice', () => { assert.deepEqual(freshOf([{ id: 3 }, { id: 4 }, { id: 5 }], 4), [{ id: 5 }]); });
