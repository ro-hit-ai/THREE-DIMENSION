// Quiz night on the stage and in the panel (docs/GAMES.md): the question stands on the big board, the answers are chosen in the panel. The rules are in quiz.js.
import { ASK, createQuiz } from './quiz.js';
import { createBoard } from './board.js';
import { sendChat } from '../api.js';

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }
const button = (text, act, className = '') => { const b = el('button', { type: 'button', textContent: text, className }); b.addEventListener('click', act); return b; };
const COLOURS = ['#d8452f', '#2468b8', '#a66b00', '#2f8f4e'], LETTERS = ['A', 'B', 'C', 'D'];
/** The host's sentence, from the AI on this computer. It is told the answer, so it need not know it; without it the game goes on just the same. */
async function hostSays({ question, answer }) {
  const r = await sendChat({ messages: [{ role: 'user', content: `You are the cheerful host of a quiz among friends. The question was: "${question}" The right answer is: ${answer}. Say one short, warm sentence that announces this answer. Do not add other facts and do not ask anything.` }] });
  return r.ok && typeof r.body?.text === 'string' && r.body.text.toLowerCase().includes(answer.toLowerCase().replace(/^(an?|the) /, '')) ? r.body.text : '';
}
function wrap(g, text, wide) { const out = ['']; for (const w of text.split(' ')) { const t = out.at(-1) ? `${out.at(-1)} ${w}` : w; if (g.measureText(t).width > wide && out.at(-1)) out.push(w); else out[out.length - 1] = t; } return out; }
/** The question and its four answers on the board; right: which one, once it is shown. */
export function paintQuestion(g, w, h, { text, choices, right }) {
  g.fillStyle = '#1b2a4a'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = '700 62px system-ui, sans-serif';
  const rows = wrap(g, text, w - 90); rows.forEach((r, i) => g.fillText(r, w / 2, 170 + (i - (rows.length - 1) / 2) * 74));
  choices.forEach((c, i) => {
    const x = 36 + (i % 2) * (w / 2 - 22), y = 350 + (i >> 1) * 190, wide = w / 2 - 50, high = 168; g.globalAlpha = right === null || right === i ? 1 : 0.28; g.fillStyle = COLOURS[i]; g.beginPath(); g.roundRect(x, y, wide, high, 26); g.fill();
    if (right === i) { g.lineWidth = 12; g.strokeStyle = '#ffffff'; g.stroke(); }
    g.fillStyle = '#ffffff'; let size = 50; do { g.font = `700 ${size}px system-ui, sans-serif`; size -= 4; } while (g.measureText(c).width > wide - 40 && size > 24); g.fillText(c, x + wide / 2, y + high / 2 + 14); g.font = '700 32px system-ui, sans-serif'; g.fillText(right === i ? '✓' : LETTERS[i], x + 34, y + 32); g.globalAlpha = 1;
  });
}

/** For the parameters see truthView.js. */
export function createQuizView({ stage, rooms, getAvatar, name, cover, onChange, tell = () => {} }) {
  const remote = rooms.debug.remote, view = () => rooms.view, ids = () => (view()?.peers ?? []).map((p) => p.id), muted = (id) => !!view()?.group?.muted.includes(id), who = (id) => (id === view()?.me ? 'You' : name(id));
  const board = createBoard({ stage, remote, cover, drawer: () => null }); let drawn = '', painted = '';
  const game = createQuiz({
    onTell: (...t) => tell('quiz', ...t),
    send: (d) => rooms.date(d), me: () => view()?.me ?? '', others: ids, able: (id) => !muted(id), comment: hostSays, onChange: () => { draw(); onChange(); },
    onStep(s) { if (s.step === 'show' && s.turn) { const me = view()?.me; if (s.got[me]) { getAvatar().feel?.('glad', 3); getAvatar().play('success').catch(() => {}); } else if (s.told[me]) getAvatar().feel?.('sorry', 2); } },
  });
  const says = el('p', { className: 'game-says' }), card = el('p', { className: 'game-card' }), choices = el('div', { className: 'game-menu quiz-choices', role: 'group' }), bar = el('i'), clock = el('div', { className: 'game-clock' }, bar), score = el('p', { className: 'game-score' }), foot = el('div', { className: 'world-row' }); says.setAttribute('role', 'status'); choices.setAttribute('aria-label', 'Answers');
  const box = el('div', { className: 'game-box', hidden: true }, says, card, choices, clock, score, foot);
  function draw() {
    const s = game.state; box.hidden = !s && !game.note; if (s && !board.on) board.begin(); if (!s && board.on) board.end();
    if (!s) { if (drawn === game.note) return; drawn = game.note; painted = ''; says.textContent = game.note; card.hidden = choices.hidden = clock.hidden = score.hidden = true; foot.hidden = false; foot.replaceChildren(button('Close', () => game.clearNote())); return; }
    const q = game.question, me = view()?.me, ranks = Object.entries(s.score).filter(([id]) => id === me || ids().includes(id)).sort((a, b) => b[1] - a[1]), all = 1 + ids().length, told = Object.keys(s.told).length;
    const key = JSON.stringify([s.step, s.q, s.turn, told, game.mine, ranks, s.host, game.lead.mayStop, all, ranks.map(([id]) => who(id))]); if (key === drawn) return; drawn = key;
    const now = `${s.q} ${s.mix} ${s.step === 'ask'} ${s.turn}`; if (now !== painted) { painted = now; board.paint((g, w, h) => paintQuestion(g, w, h, q)); }
    const end = s.step === 'end', ask = s.step === 'ask', top = ranks[0]?.[1];
    says.textContent = end ? (!top ? 'That was the quiz!' : ranks.filter((r) => r[1] === top).length > 1 ? '🏆 A tie at the top!' : ranks[0][0] === me ? '🏆 You won the quiz!' : `🏆 ${who(ranks[0][0])} won the quiz!`) : ask ? `Question ${s.turn} of ${s.turns}` : `🎙 ${s.host}`;
    card.hidden = end; card.textContent = q.text; choices.hidden = end; clock.hidden = !ask; score.hidden = false;
    choices.replaceChildren(...(end ? [] : q.choices.map((c, i) => { const b = button(`${q.right === i ? '✓ ' : ''}${c}`, () => game.choose(i)); b.style.background = COLOURS[i]; b.disabled = !ask || game.mine !== null || muted(me); b.classList.toggle('mine', game.mine === i); b.classList.toggle('dim', ask ? game.mine !== null && game.mine !== i : q.right !== i); b.setAttribute('aria-pressed', String(game.mine === i)); return b; })));
    score.textContent = ask && told ? `${told} of ${all} have answered` : ranks.length ? ranks.slice(0, 5).map(([id, n]) => `${who(id)} ${n}`).join(' · ') : 'The quicker the answer, the more points.';
    foot.replaceChildren(...(end ? [button('Close', () => game.close()), button('Play again', () => game.start(), 'primary')] : game.lead.mayStop ? [button('Stop the game', () => game.stop())] : [])); foot.hidden = !foot.childElementCount;
  }
  return {
    box, game, label: '🧠 Quiz night',
    get on() { return !!game.state; }, get can() { return !game.state && ids().length > 0 && !muted(view()?.me); },
    start(own) { game.start(own); }, left() { game.lead.left(); }, take(id, data) { game.take(id, data); }, hello() { game.hello(); }, end() { game.end(); if (board.on) board.end(); box.hidden = true; drawn = painted = ''; },
    aim(cam) { cam.position.set(0, 1.5, 5.6); cam.lookAt(0, 1.15, 0); },
    tick(dt) { game.tick(dt); const s = game.state; if (!s) return; board.tick(1 + ids().length); bar.style.width = `${Math.max(0, Math.min(100, (100 * s.left) / ASK))}%`; },
  };
}
