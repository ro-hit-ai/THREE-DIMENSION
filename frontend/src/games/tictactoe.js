// Tic-tac-toe for two (docs/GAMES.md): asking, whose turn it is, who won. Goes over the room's line for two, as world/together.js does; both pages work out
// the same game from the same moves. What arrives is checked here. No DOM and no three.js, so the tests play two pages against each other.

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
/** The three in a row on a board of nine, or null. */
export const lineOf = (board) => LINES.find(([a, b, c]) => board[a] && board[a] === board[b] && board[a] === board[c]) ?? null;
const whole = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;

/**
 * @param send (data) to the other page; first () -> true on one of the two pages: who begins when both asked at once
 * @param onTell: see teller.js; stopping is told by the button (duo.js), for stop () is also called when one of the two goes
 * @param onMove (who, cell), onEnd ('me' | 'them' | 'draw'): for what the avatars do
 */
export function createTicTacToe({ send, first = () => true, onChange = () => {}, onMove = () => {}, onEnd = () => {}, onTell = () => {} }) {
  let stage = 'none', cross = false, round = 0, moves = [], result = null; // stage: none | asked (by us) | asks (they do) | on; cross: we have the crosses, for the whole game
  const score = { me: 0, them: 0, draw: 0 };
  const say = (t) => send({ ttt: t }), other = (who) => (who === 'me' ? 'them' : 'me');
  const opens = () => (cross === (round % 2 === 0) ? 'me' : 'them'); // the crosses begin the first round, then in turn
  const turn = () => (stage !== 'on' || result ? null : moves.length % 2 ? other(opens()) : opens());
  const board = () => { const b = Array(9).fill(null); moves.forEach((cell, i) => { b[cell] = i % 2 ? other(opens()) : opens(); }); return b; };
  function start(mine, own = mine) { stage = 'on'; onTell('joined', { started: own }); cross = mine; round = 0; moves = []; result = null; Object.assign(score, { me: 0, them: 0, draw: 0 }); }
  function put(who, cell) {
    if (turn() !== who || !whole(cell, 8) || moves.includes(cell)) return false;
    moves.push(cell); onMove(who, cell);
    const line = lineOf(board()); if (line || moves.length === 9) { result = { who: line ? who : 'draw', line }; score[result.who]++; onTell('ended', {}); onEnd(result.who); }
    return true;
  }
  function next(n) { if (n === round + 1 && result) { round = n; moves = []; result = null; } }
  function over() { stage = 'none'; moves = []; result = null; }
  const api = {
    get stage() { return stage; }, get board() { return board(); }, get turn() { return turn(); }, get result() { return result; }, get score() { return { ...score }; }, get round() { return round; },
    /** Whether ours are the crosses; the other one has the rings. */
    get cross() { return cross; },
    ask() { if (stage === 'asks') { api.answer(true); return; } if (stage !== 'none') return; say({ ask: 1 }); stage = 'asked'; onChange(); },
    answer(yes) { if (stage !== 'asks') return; say(yes ? { yes: 1 } : { no: 1 }); if (yes) start(false); else over(); onChange(); }, // whoever asked begins
    put(cell) { const n = moves.length; if (!put('me', cell)) return false; say({ cell, n, round }); onChange(); return true; },
    again() { if (!result) return; say({ again: round + 1 }); next(round + 1); onChange(); },
    /** Never mind, or enough. */
    stop() { if (stage === 'none') return; say({ no: 1 }); over(); onChange(); },
    /** They have left. */
    alone() { if (stage !== 'none') { over(); onChange(); } },
    take(data) {
      const t = data?.ttt; if (!t || typeof t !== 'object') return;
      if (t.ask) { if (stage === 'asked') start(!!first(), true); else if (stage === 'none') stage = 'asks'; } // both asked at once: that is two yeses
      else if (t.yes) { if (stage === 'asked') start(true); } else if (t.no) over();
      else if ('again' in t) next(t.again); else if ('cell' in t && t.round === round && t.n === moves.length) put('them', t.cell);
      onChange();
    },
  };
  return api;
}
