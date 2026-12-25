// Truth or dare on the stage and in the panel (docs/GAMES.md), for two or for a group. The rules are in truthDare.js, the bottle in bottle.js.
import { iconWords } from '../ui/icons.js';
import { DO, PICK, SPIN, createTruthDare } from './truthDare.js';
import { createBottle } from './bottle.js';

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }
const button = (text, act, className = '') => { const b = iconWords(el('button', { type: 'button', className }), text); b.addEventListener('click', act); return b; };

/** @param rooms the live room; name (id) -> how someone is called; cover () see fit.js; onChange (): draw the panel again */
export function createTruthView({ stage, rooms, getAvatar, name, cover, calm = () => false, onChange, tell = () => {} }) {
  const remote = rooms.debug.remote, view = () => rooms.view, ids = () => (view()?.peers ?? []).map((p) => p.id), muted = (id) => !!view()?.group?.muted.includes(id);
  const body = (id) => (id === view()?.me ? getAvatar() : remote.avatarOf(id));
  const bottle = createBottle({ stage, cover, calm }); let drawn = '';
  const game = createTruthDare({
    onTell: (...t) => tell('truth', ...t),
    send: (d) => rooms.date(d), me: () => view()?.me ?? '', others: ids, able: (id) => !muted(id), onChange: () => { draw(); onChange(); },
    onStep(s) {
      open();
      if (s.step === 'spin') { const p = body(s.by)?.object3d; const seen = p?.visible; bottle.spin(seen ? p.position.x : 0, seen ? p.position.z : 6, Math.max(0.5, s.left - 0.4)); }
      if (s.step === 'pick' && game.mine) getAvatar().feel?.('glad', 2);
    },
  });
  const says = el('p', { className: 'game-says' }), card = el('p', { className: 'game-card' }), bar = el('i'), clock = el('div', { className: 'game-clock' }, bar), acts = el('div', { className: 'world-row game-acts' }), foot = el('div', { className: 'world-row' }); says.setAttribute('role', 'status'); card.setAttribute('aria-live', 'polite');
  const box = el('div', { className: 'game-box', hidden: true }, says, card, clock, acts, foot);
  function open() { if (bottle.on) return; bottle.begin(); remote.ride(() => null, { pets: true }); }
  function shut() { if (!bottle.on) return; bottle.end(); remote.ride(null); }
  function draw() {
    const s = game.state; box.hidden = !s && !game.note; if (!s) shut();
    const c = game.card, key = JSON.stringify([s && [s.step, s.by, s.turn, s.swapped], c, game.note, game.lead.mayStop, s && name(s.by)]); if (key === drawn) return; drawn = key;
    if (!s) { says.textContent = game.note; card.hidden = clock.hidden = acts.hidden = true; foot.hidden = false; foot.replaceChildren(button('Close', () => game.clearNote())); return; }
    const mine = game.mine, who = mine ? 'you' : name(s.by);
    says.textContent = s.step === 'spin' ? 'Who is next?' : s.step === 'pick' ? (mine ? 'Your turn. Truth or dare?' : `${who}: truth or dare?`) : `${s.kind === 'truth' ? 'Truth' : 'Dare'} for ${who}`;
    card.hidden = !c; card.textContent = c?.text ?? ''; clock.hidden = s.step === 'spin';
    acts.replaceChildren(...(!mine || s.step === 'spin' ? [] : s.step === 'pick' ? [button('Truth', () => game.pick('truth'), 'primary'), button('Dare', () => game.pick('dare'), 'primary'), button('Pass', () => game.done())]
      : [c.act && button('[stars] My avatar does it', () => getAvatar().play(c.act).catch(() => {})), !s.swapped && button('Another one', () => game.swap()), button('Pass', () => game.done()), button('Done', () => game.done(), 'primary')].filter(Boolean))); acts.hidden = !acts.childElementCount;
    foot.replaceChildren(...(game.lead.mayStop ? [button('Stop the game', () => game.stop())] : [])); foot.hidden = !foot.childElementCount;
  }
  return {
    box, game, label: 'Truth or dare',
    get on() { return !!game.state; }, get can() { return !game.state && ids().length > 0 && !muted(view()?.me); },
    start(own) { game.start(own); }, left() { game.lead.left(); }, take(id, data) { game.take(id, data); }, hello() { game.hello(); },
    end() { game.end(); shut(); box.hidden = true; drawn = ''; },
    /** For a selfie: both, and the bottle. */
    aim(cam) { cam.position.set(0, 1.5, 4.4); cam.lookAt(0, 1.0, 0); },
    tick(dt) {
      game.tick(dt); const s = game.state; if (!s) return;
      let far = 0.45; for (const id of [view()?.me, ...remote.ids]) { const a = body(id); if (a?.object3d.visible) far = Math.max(far, Math.abs(a.object3d.position.x)); }
      bottle.tick(dt, Math.round((2 * far + (remote.withPets ? 1.7 : 1)) * 10) / 10);
      bar.style.width = `${Math.max(0, Math.min(100, (100 * s.left) / (s.step === 'do' ? DO : s.step === 'pick' ? PICK : SPIN)))}%`;
    },
  };
}
