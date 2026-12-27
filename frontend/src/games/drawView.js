// Draw and guess in a group hangout (docs/GAMES.md): what the panel shows, the pad of whoever draws, and the board on the stage. The rules are in drawGuess.js.
import { CHOOSE, COLOURS, DRAW, HIGH, WIDTHS, createDrawGuess } from './drawGuess.js';
import { createBoard, createPainter } from './board.js';

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }
const button = (text, act, className = '') => { const b = el('button', { type: 'button', textContent: text, className }); b.addEventListener('click', act); return b; };
const NAMES = ['Black', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Brown', 'White'], THICK = ['Thin', 'Medium', 'Thick'];

/**
 * @param rooms the live room; name (id) -> how someone is called; cover () see fit.js; line (l): puts something into the chat, as world/groups.js add(); tell (activity, what, info): teller.js; onChange (): draw the panel again
 */
export function createDrawView({ stage, rooms, getAvatar, name, cover, line, onChange, tell = () => {} }) {
  const remote = rooms.debug.remote, view = () => rooms.view, who = (id) => (id === view()?.me ? 'You' : name(id)), body = (id) => (id === view()?.me ? getAvatar() : remote.avatarOf(id)), muted = (id) => !!view()?.group?.muted.includes(id);
  let sketched = -9, time = 0, drawn = '';
  const dg = createDrawGuess({
    onTell: (...t) => tell('draw', ...t),
    send: (d) => rooms.date(d), me: () => view()?.me ?? '', others: () => (view()?.peers ?? []).map((p) => p.id), able: (id) => !muted(id),
    onInk(list) { board.ink(list); pen?.ink(list); if (time - sketched > 1.3 && stage.camera.aspect >= 0.8) { sketched = time; body(dg.state?.by)?.play('sketch')?.catch?.(() => {}); } },
    onWipe() { board.wipe(); pen?.clear(); },
    onLine(l) {
      if (l.right) { line({ who: 'note', text: l.id === 'me' ? 'You guessed it.' : `${name(l.id)} guessed it.` }); if (l.id === 'me') { getAvatar().feel?.('glad', 3); getAvatar().play('success').catch(() => {}); } return; }
      line({ who: l.id === 'me' ? 'me' : 'them', id: l.id, name: l.id === 'me' ? undefined : name(l.id), text: l.text }); if (l.close) line({ who: 'note', text: 'So close! One letter is different.' });
    },
    onChange: () => { draw(); onChange(); },
  });
  const board = createBoard({ stage, remote, cover, drawer: () => (dg.mine ? 'me' : dg.state?.by) });

  // ---- in the panel ----
  const says = el('p', { className: 'game-says' }), hint = el('p', { className: 'game-hint' }), score = el('p', { className: 'game-score' }), acts = el('div', { className: 'world-row' }), bar = el('i'), clock = el('div', { className: 'game-clock' }, bar); says.setAttribute('role', 'status');
  const box = el('div', { className: 'game-box', hidden: true }, says, hint, clock, score, acts);
  // ---- over the picture: the words to choose from, and the pad ----
  const pad = el('canvas', { width: 1000, height: HIGH, className: 'game-pad' }), choice = el('div', { className: 'game-choice' }); pad.setAttribute('role', 'img'); pad.setAttribute('aria-label', 'Draw here');
  let pen = null, colour = 0, width = 1, holds = null;
  const pick = (group, i) => group.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  const colours = el('div', { className: 'game-colours', role: 'group' }, ...COLOURS.map((c, i) => { const b = button('', () => { colour = i; pick(colours, i); }); b.style.background = c; b.setAttribute('aria-label', NAMES[i]); b.title = i === COLOURS.length - 1 ? 'White, also to rub out' : NAMES[i]; return b; })); colours.setAttribute('aria-label', 'Colour');
  const widths = el('div', { className: 'game-widths', role: 'group' }, ...WIDTHS.map((w, i) => { const b = button('', () => { width = i; pick(widths, i); }); b.append(el('i')); b.firstChild.style.width = b.firstChild.style.height = `${6 + 6 * i}px`; b.setAttribute('aria-label', THICK[i]); return b; })); widths.setAttribute('aria-label', 'Thickness'); pick(colours, 0); pick(widths, 1);
  const tools = el('div', { className: 'game-tools' }, colours, widths, button('↩ Undo', () => dg.undo()), button('Clear', () => dg.wipe()));
  const easel = el('div', { className: 'game-easel', hidden: true }, choice, pad, tools);
  const spot = (e) => { const r = pad.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 1000, ((e.clientY - r.top) / r.height) * HIGH]; };
  pad.addEventListener('pointerdown', (e) => { if (holds !== null || e.button) return; holds = e.pointerId; pad.setPointerCapture(e.pointerId); dg.pen(...spot(e), { colour, width }); e.preventDefault(); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId !== holds) return; for (const p of e.getCoalescedEvents?.().slice(-6) ?? [e]) dg.pen(...spot(p)); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, (e) => { if (e.pointerId === holds) holds = null; });

  const spaces = (letters) => letters.map((n) => '_ '.repeat(n).trim()).join('   ');
  function draw() {
    const s = dg.state, on = !!s; box.hidden = !s && !dg.note; easel.hidden = !(on && dg.mine && (s.step === 'draw' || dg.words));
    if (s && !board.on) board.begin(); if (!s && board.on) board.end();
    if (!s) { says.textContent = dg.note; hint.hidden = clock.hidden = score.hidden = true; if (drawn !== 'note') { drawn = 'note'; acts.replaceChildren(button('Close', () => { box.hidden = true; })); } return; }
    const left = Math.max(0, Math.ceil(s.left)), them = s.by && who(s.by), mine = dg.mine, got = s.got.includes(view()?.me), ranks = Object.entries(s.score).filter(([id]) => id === view()?.me || view()?.peers.some((p) => p.id === id)).sort((a, b) => b[1] - a[1]);
    clock.hidden = s.step !== 'draw' && s.step !== 'choose'; bar.style.width = `${Math.min(100, (100 * s.left) / (s.step === 'draw' ? DRAW : CHOOSE))}%`; clock.title = `${left} s`;
    const key = JSON.stringify([s.step, s.by, s.turn, s.got, s.word, s.letters, ranks, dg.words, dg.word, dg.leads, them, s.step === 'draw' && left <= 10 && left]);
    if (key === drawn) return; drawn = key;
    says.textContent = s.step === 'choose' ? (mine ? 'Your turn. Choose what you draw.' : `${them} is choosing what to draw…`) : s.step === 'draw' ? (mine ? `Draw: ${dg.word}` : got ? 'You guessed it.' : `What is ${them} drawing?`) : s.step === 'show' ? (s.word ? `It was: ${s.word}` : 'Time is up!') : !ranks.length ? 'The game is over.' : ranks.length > 1 && ranks[0][1] === ranks[1][1] ? 'A tie at the top.' : `${ranks[0][0] === view()?.me ? 'You won.' : `${who(ranks[0][0])} won!`}`;
    hint.hidden = !(s.step === 'draw' && s.letters && !mine && !got); if (!hint.hidden) { hint.textContent = spaces(s.letters); hint.setAttribute('aria-label', `${s.letters.join(' and ')} letters`); }
    score.hidden = !ranks.length && s.step !== 'draw'; score.textContent = ranks.length ? ranks.slice(0, 5).map(([id, n]) => `${who(id)} ${n}`).join(' · ') : `Turn ${s.turn} of ${s.turns}`;
    acts.replaceChildren(...(s.step === 'end' ? [button('Close', () => dg.close()), button('Play again', () => dg.start(), 'primary')] : dg.leads ? [button('Stop the game', () => dg.stop())] : [])); acts.hidden = !acts.childElementCount;
    choice.replaceChildren(...(dg.words ? [el('p', { textContent: 'What will you draw?' }), ...dg.words.map((w, i) => button(w, () => dg.choose(i), 'primary'))] : [])); choice.hidden = !dg.words; pad.hidden = tools.hidden = !!dg.words;
    if (!easel.hidden && !dg.words) { pen ??= createPainter(pad); }
  }
  /** The pad takes the part of the picture that is free. */
  let laid = '';
  function lay() {
    if (easel.hidden) return; const c = stage.renderer.domElement, { left = 0, right = 0, bottom = 0 } = cover(), w = c.clientWidth - left - right, h = c.clientHeight - bottom, key = `${w} ${h} ${left}`; if (key === laid) return; laid = key;
    const phone = w < 560, bars = phone ? 172 : 56, wide = Math.max(phone ? 150 : 180, Math.min(w - 20, ((h - bars - 24) * 1000) / HIGH, 1100)); Object.assign(easel.style, { left: `${left + w / 2}px`, top: `${Math.max(8, (h - bars - (wide * HIGH) / 1000) / 2)}px`, width: `${phone ? w - 20 : Math.round(wide)}px` }); pad.style.width = phone ? `${Math.round(wide)}px` : '';
  }
  return {
    box, easel, dg, label: 'Draw and guess',
    get on() { return !!dg.state; },
    /** Whether there are enough people to play. */
    get can() { return !dg.state && (view()?.peers.length ?? 0) > 0 && !muted(view()?.me); },
    start(own) { dg.start(own); }, left() { dg.left(); }, take: (id, data) => dg.take(id, data), guess: (text) => dg.guess(text), get guesses() { return dg.guesses; }, hello() { dg.hello(); },
    end() { dg.end(); board.end(); easel.hidden = box.hidden = true; drawn = laid = ''; },
    tick(dt) { time += dt; dg.tick(dt); if (dg.state) { board.tick(1 + (view()?.peers.length ?? 0)); lay(); bar.style.width = `${Math.max(0, Math.min(100, (100 * dg.state.left) / (dg.state.step === 'draw' ? DRAW : CHOOSE)))}%`; } },
  };
}
