// What a game tells about the person at this page, and only about them (docs/GAMES.md, docs/ABIA.md): they joined, it came to its end, they stopped it. Silent
// unless somebody listens. When a game is over because someone else left or stopped it, nothing is told: that must not look like a stop of one's own.
/** tell ('joined' { started: true | false } | 'ended' | 'stopped'). game: a mark that is the same for one game on every page. */
export function createTeller(tell = () => {}) {
  let mine = null, done = false, count = 0; // mine: the game we joined; count: what we did in it
  const over = (game, what) => { if (mine !== game || done) return; done = true; tell(what, {}); };
  return {
    /** We began it (started), or did something in it for the first time. */
    joined(game, started = false) { if (mine === game) return; mine = game; done = false; count = 0; tell('joined', { started }); },
    /** For a game without an end: after so many things done in it, it counts as played. */
    did(game, enough) { if (mine === game && ++count >= enough) over(game, 'ended'); },
    ended(game) { over(game, 'ended'); }, stopped(game) { over(game, 'stopped'); },
    /** Two began at once and ours gave way: it is still the one game we joined. */
    moved(from, to) { if (mine === from) mine = to; },
  };
}
