// The games two people can play when they are away together (docs/GAMES.md): the buttons for the panel, joined to the stage and to the other page.
import { iconWords } from '../ui/icons.js';
import { TOUCH } from '../avatar/reach.js';
import { createTicTacToe } from './tictactoe.js';
import { createTable, reachTo } from './table.js';
import { createTruthView } from './truthView.js';
import { createBallView } from './ballView.js';
import { createQuizView } from './quizView.js';

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }
const button = (text, act, className = '') => { const b = iconWords(el('button', { type: 'button', className }), text); b.addEventListener('click', act); return b; };

/**
 * @param theirs () -> their avatar or null; them () -> their name; tell (activity, what, info): teller.js; first () -> true on one of the two pages; cover () see table.js; onChange (): draw the panel again
 */
export function createDuo({ stage, rooms, remote, getAvatar, theirs, them, send, first, cover, calm, onChange, tell = () => {} }) {
  const mine = () => getAvatar(), who = (w) => (w === 'me' ? mine() : theirs()), act = (a, name, opts) => a?.play(name, opts)?.catch?.(() => {});
  let after = []; // what happens a little later: { at, run }
  let time = 0;
  const later = (s, run) => after.push({ at: time + s, run });
  const table = createTable({ stage, remote, getAvatar, cover, onField: (cell) => ttt.put(cell) });
  const ttt = createTicTacToe({
    onTell: (...t) => tell('tictactoe', ...t),
    send, first, onChange: () => { draw(); onChange(); },
    onMove(w, cell) { table.point(null); table.put(cell, ttt.cross === (w === 'me'), TOUCH); act(who(w), 'reach', reachTo(cell, w === 'me' ? 0 : 1)); },
    onEnd(w) {
      const line = ttt.result.line; table.win(line);
      later(1.5, () => { mine().feel?.(w === 'them' ? 'sorry' : 'glad', 3); if (w === 'me') act(mine(), 'success'); }); // the other page hears of it, as of all we do (rooms/tap.js)
    },
  });
  const says = el('p', { className: 'game-says' }), score = el('p', { className: 'game-score' }), ask = el('div', { className: 'world-row' }), acts = el('div', { className: 'world-row' }); says.setAttribute('role', 'status');
  const fields = Array.from({ length: 9 }, (_, i) => button('', () => ttt.put(i))), grid = el('div', { className: 'game-grid', role: 'group' }, ...fields); grid.setAttribute('aria-label', 'Tic-tac-toe');
  const own = el('div', { className: 'game-box', hidden: true }, says, grid, score, ask, acts), more = { stage, rooms, getAvatar, name: () => them(), cover, calm, tell, onChange: () => { draw(); onChange(); } }, truth = createTruthView(more), ball = createBallView(more), quiz = createQuizView(more), games = [quiz, truth, ball];
  const box = el('div', { className: 'game-boxes' }, own, ...games.map((g) => g.box)), menu = el('div', { className: 'game-menu', hidden: true }, button('Tic-tac-toe', () => ttt.ask()), ...games.map((g) => button(g.label, () => g.start())));
  const opener = button('[games] Games', () => { menu.hidden = !menu.hidden; opener.setAttribute('aria-expanded', String(!menu.hidden)); }); opener.setAttribute('aria-expanded', 'false');
  let round = -1, drawn = '';
  /** Only before the first round is over: after that it was played to its end. */
  const quit = () => { if (ttt.stage === 'on' && !ttt.result && ttt.round === 0) tell('tictactoe', 'stopped', {}); };
  function shut() { menu.hidden = true; opener.setAttribute('aria-expanded', 'false'); }
  function draw() {
    const on = ttt.stage === 'on', name = them();
    if (on && !table.on) { round = 0; table.begin((cell) => ttt.turn === 'me' && !ttt.board[cell]); }
    if (!on && table.on) { after = []; table.end(theirs()); }
    if (on && ttt.round !== round) { round = ttt.round; after = []; table.clear(); }
    const other = games.find((g) => g.on); for (const g of games) if (g.on && (g !== other || ttt.stage !== 'none')) { if (on || g !== other) g.end(); else ttt.stop(); } // one at a time
    const busy = ttt.stage !== 'none' || !!other; if (busy) shut();
    own.hidden = ttt.stage === 'none'; opener.disabled = busy; grid.hidden = score.hidden = !on;
    const b = ttt.board, r = ttt.result, s = ttt.score, key = JSON.stringify([ttt.stage, b, r, name, ttt.turn, ttt.cross]);
    if (key === drawn) return; drawn = key;
    says.textContent = ttt.stage === 'asked' ? `Waiting for ${name}’s yes to tic-tac-toe…` : ttt.stage === 'asks' ? `${name} would like to play tic-tac-toe.` : !on ? '' : r ? (r.who === 'draw' ? 'Nobody won this one.' : r.who === 'me' ? 'You won.' : `${name} won this one.`) : ttt.turn === 'me' ? `Your turn: you are ${ttt.cross ? '✕' : '◯'}` : `${name} is thinking…`;
    score.textContent = `You ${s.me} · ${name} ${s.them}${s.draw ? ` · draws ${s.draw}` : ''}`;
    fields.forEach((f, i) => { const v = b[i], sign = v ? (ttt.cross === (v === 'me') ? '✕' : '◯') : ''; f.textContent = sign; f.className = `${sign === '✕' ? 'cross' : sign ? 'ring' : ''}${r?.line?.includes(i) ? ' won' : ''}`; f.disabled = ttt.turn !== 'me' || !!v; f.setAttribute('aria-label', `Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}: ${v === 'me' ? 'yours' : v ? `${name}’s` : 'free'}`); });
    ask.hidden = ttt.stage !== 'asks'; if (!ask.childElementCount) ask.append(button('Not now', () => ttt.answer(false)), button('Yes, play', () => ttt.answer(true), 'primary'));
    acts.replaceChildren(...(ttt.stage === 'asked' ? [button('Never mind', () => ttt.stop())] : on ? [button('Stop the game', () => { quit(); ttt.stop(); }), r && button('Play again', () => ttt.again(), 'primary')].filter(Boolean) : [])); acts.hidden = !acts.childElementCount;
  }
  return {
    box, menu, opener, ttt, truth, ball, quiz,
    /** A game has the stage. */
    get on() { return table.on || games.some((g) => g.on); },
    /** here: whether the other one is with us */
    draw(here) { opener.hidden = !here; if (!here) { shut(); ttt.alone(); for (const g of games) if (g.on) g.end(); } draw(); },
    take(id, data) { ttt.take(data); for (const g of games) g.take(id, data); },
    /** In somebody's home: only what is played at a table or standing still. */
    indoors(yes) { games.forEach((g, i) => { menu.children[i + 1].hidden = yes && g !== truth; }); },
    /** We press Back or Get out while a game goes on. */
    left() { quit(); for (const g of games) g.left(); },
    end() { ttt.stop(); for (const g of games) g.end(); shut(); },
    /** Puts a camera on the two at the table, for a selfie. */
    aim(cam) { const g = games.find((x) => x.on); if (g) { g.aim(cam); return; } cam.position.set(0, 1.55, 3.0); cam.lookAt(0, 0.98, 0); },
    tick(dt) { time += dt; const now = after.filter((a) => a.at <= time); if (now.length) { after = after.filter((a) => a.at > time); now.forEach((a) => a.run()); } table.tick(dt, theirs(), calm()); for (const g of games) g.tick(dt); },
  };
}
