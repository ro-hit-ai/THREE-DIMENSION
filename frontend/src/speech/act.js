// The avatar acts out its words: a wave at "hello", fingers at "three things", a shrug at "I don't know". Plain rules on the English text and the
// loudness of its sound; nothing is sent anywhere. When a word is said is worked out like the talking beats (backend/app/beats.py): the pauses of
// the sound are matched with the commas and full stops, and the words in between share the time by their length. Usually good to about a third of a second, now and then half a second off.
// Pure logic, on the clock of the speech, so a video made frame by frame gets the same.
import { BeatTracker } from './sync.js';

const QUIET = 0.2, SHORTEST = 0.12; // what counts as a pause: this quiet, for this long (s)
const MARK = /[.!?,;:]+(?=["'”’)\]]*(?:\s|$))/g;

/** The words as they are said: without the *stars*, on one line. */
export const spoken = (text) => String(text ?? '').replace(/\*/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

/** { from, to, pauses: [[from, to]] } in seconds, or null when it is silent. */
export function pausesOf({ envelope = [], frame_ms = 25 }) {
  const dt = frame_ms / 1000, first = envelope.findIndex((v) => v > QUIET), pauses = [];
  if (first < 0) return null;
  let last = envelope.length - 1; while (envelope[last] <= QUIET) last--;
  for (let i = first, start = -1; i <= last; i++) {
    if (envelope[i] <= QUIET) { if (start < 0) start = i; } else if (start >= 0) { if ((i - start) * dt >= SHORTEST - 1e-9) pauses.push([start * dt, i * dt]); start = -1; }
  }
  return { from: first * dt, to: (last + 1) * dt, pauses };
}

/** when(i): the time at which the character i of the spoken text is said, or null when there is no sound to measure. */
export function timing(said, track) {
  const sound = pausesOf(track);
  if (!sound || !said) return null;
  const upTo = [0]; // how long the text takes up to each character, in no particular unit: a digit is a whole word, a space nothing much
  for (const c of said) upTo.push(upTo.at(-1) + (/\p{N}/u.test(c) ? 3.5 : /\p{L}/u.test(c) ? 1 : /\s/.test(c) ? 0.4 : 0));
  const total = upTo.at(-1) || 1, voiced = sound.to - sound.from - sound.pauses.reduce((s, [a, b]) => s + b - a, 0);
  const rate = voiced / total, marks = [];
  for (const m of said.matchAll(MARK)) if (m.index + m[0].length < said.length) marks.push({ at: m.index, end: m.index + m[0].length, stop: /[.!?]/.test(m[0]) });
  // which pause is which mark: all of them together, so the talk between two marks takes about as long as its words need; a full stop is a long pause
  const quietUpTo = [0]; for (const [x, y] of sound.pauses) quietUpTo.push(quietUpTo.at(-1) + y - x);
  const best = marks.map(() => []); // [mark][pause] -> { cost, from }: the cheapest way to get there
  const missed = (from, to) => { let c = 0; for (let m = from; m < to; m++) c += marks[m].stop ? 0.9 : 0.3; return c; };
  const step = (m0, p0, m, p) => { // from the mark m0 at the pause p0 (-1: the start) to the mark m at the pause p (their number: the end)
    const t0 = p0 < 0 ? sound.from : sound.pauses[p0][1], t1 = p < sound.pauses.length ? sound.pauses[p][0] : sound.to;
    const talk = t1 - t0 - (quietUpTo[p] - quietUpTo[p0 + 1]), need = (upTo[m < marks.length ? marks[m].at : said.length] - upTo[m0 < 0 ? 0 : marks[m0].end]) * rate;
    return Math.abs(talk - need) + missed(m0 + 1, m);
  };
  let end = { cost: step(-1, -1, marks.length, sound.pauses.length), from: null };
  for (let m = 0; m < marks.length; m++) for (let p = 0; p < sound.pauses.length; p++) {
    const [x, y] = sound.pauses[p], gain = Math.min(0.7, y - x) * (marks[m].stop ? 1.5 : 0.5);
    let here = { cost: step(-1, -1, m, p) - gain, from: null, m, p };
    for (let m0 = Math.max(0, m - 3); m0 < m; m0++) for (let p0 = Math.max(0, p - 12); p0 < p; p0++) { const cost = best[m0][p0].cost + step(m0, p0, m, p) - gain; if (cost < here.cost) here = { cost, from: best[m0][p0], m, p }; }
    best[m][p] = here;
    const cost = here.cost + step(m, p, marks.length, sound.pauses.length);
    if (cost < end.cost) end = { cost, from: here };
  }
  const fixed = [[said.length, sound.to]]; // [character, time], both growing
  for (let b = end.from; b; b = b.from) fixed.unshift([marks[b.m].at, sound.pauses[b.p][0]], [marks[b.m].end, sound.pauses[b.p][1]]);
  fixed.unshift([0, sound.from]);
  return (i) => {
    const k = Math.max(1, fixed.findIndex(([at]) => at >= i)), [a, ta] = fixed[k - 1], [b, tb] = fixed[k], span = upTo[b] - upTo[a];
    return span > 0 ? ta + ((upTo[i] - upTo[a]) / span) * (tb - ta) : ta;
  };
}

// ---- which words ----
const START = "(?:^|[.!?,;:]\\s+|[.!?]\"\\s*|\\b(?:and|so|well|oh|okay|ok),?\\s+)"; // where a sentence or a part of one begins
const rule = (name, pattern, more = {}) => ({ name, pattern: new RegExp(pattern, 'gi'), ...more });
const NUMBERS = { two: 2, three: 3, four: 4, five: 5 }, ORDER = { first: 1, firstly: 1, second: 2, secondly: 2, third: 3, thirdly: 3, fourth: 4, fourthly: 4, fifth: 5, one: 1, two: 2, three: 3, four: 4, five: 5 };
/** Numbers of these are not counted on the fingers: "three years ago", "two percent". */
const MEASURE = /^(?:years?|months?|weeks?|days?|hours?|minutes?|seconds?|times?|percent|dollars?|euros?|pounds?|rupees?|cents?|degrees?|kilomet\w+|met(?:er|re)s?|miles?|kilos?|kilograms?|grams?|inches|feet|lit(?:er|re)s?|o'clock|hundreds?|thousands?|millions?|billions?)$/i;
/** In order of what matters when two are too close together. the group (?<w>...) is the word the gesture belongs to. */
const RULES = [
  rule('hello', `${START}(?<w>hello|hi|hey|greetings|namaste|good (?:morning|afternoon|evening))\\b(?! (?:is|was|means)\\b)`, { rank: 5 }),
  rule('hello', "\\b(?<w>goodbye|good bye|bye(?:[ -]bye)?|farewell|good night|see you (?:soon|later|tomorrow|again|next|there)|until next time)\\b", { rank: 5 }),
  rule('shrug', "\\b(?<w>i (?:really |just )?(?:don't|do not) know|i(?:'m| am) not (?:so |really |quite |entirely )?(?:sure|certain)|(?:i(?:'ve| have) )?no idea|who knows|hard to say)\\b", { rank: 4 }),
  rule('shake', `${START}(?<w>no)(?=[,.!;]| (?:thanks|thank you|way|problem)\\b)`, { rank: 4, not: /^no problem/i }),
  rule('shake', "\\b(?<w>of course not|absolutely not|definitely not|certainly not|not at all|never)\\b", { rank: 3, not: /^never ?mind/i }),
  rule('yes', `${START}(?<w>yes|yeah|yep|sure|exactly|absolutely|certainly|definitely|of course|that's (?:right|true|correct)|you're (?:right|welcome)|i agree)\\b(?! not\\b)`, { rank: 3 }),
  rule('count', `${START}(?<w>first|firstly|second|secondly|third|thirdly|fourth|fourthly|fifth|(?:one|two|three|four|five)(?=[,:.]))\\b(?! (?:time|of all the)\\b)`, { rank: 4, number: (w) => ORDER[w.toLowerCase()] }),
  rule('count', "\\bthe (?<w>first|second|third|fourth|fifth) (?:one|thing|step|point|reason|part|is|tip|rule|way|question)\\b", { rank: 4, number: (w) => ORDER[w.toLowerCase()] }),
  rule('count', "(?<![\\d.,:$€£])\\b(?<w>two|three|four|five|[2-5])(?= (?:[a-z-]+ ){0,2}?[a-z-]{2,}s\\b)(?![.,]\\d)", { rank: 3, number: (w) => NUMBERS[w.toLowerCase()] ?? Number(w), things: true }),
  rule('open', "\\b(?<w>welcome|everyone|everybody|all of you|ladies and gentlemen|dear friends)\\b", { rank: 2 }),
];
const APART = 2.1, SHORT = 1.6, IN_A_ROW = 1.1; // seconds between two gestures; after a short one; between two that count on
const LONG = ['hello', 'open'];
/** How long before the word a gesture starts, so it is there with it. */
const LEAD = { hello: 0.2, open: 0.35, shrug: 0.15, shake: 0.1, yes: 0.1, count: 0.38 };

const SAD = /\b(?:i'm (?:so |very |really )?sorry|i am (?:so |very |really )?sorry|sorry to hear|unfortunately|sadly|i'm afraid|passed away|(?:so|very|really|feel|feeling|is|am|i'm|it's) sad|heartbr\w+|we lost|i miss(?:ed)? (?:you|him|her|them))\b/i;
const GLAD = /\b(?:glad|happy|great|wonderful|fantastic|amazing|excellent|awesome|excited|congratulations|i love|we love|lovely|nice to (?:meet|see)|good to see|thank you|thanks|well done|enjoy|delighted|welcome)\b/i;
const TURNED = /\b(?:not|never|isn't|wasn't|aren't|don't|didn't|can't|won't|no)\b/i; // "not happy" is not a happy sentence, and not a sad one either

/**
 * What to do when. text: as it was typed; track: the answer of /api/speech.
 * @returns [{ t: seconds at which to start, play: gesture name } | { t, feel: 'glad' | 'sorry', seconds }], in order of time
 */
export function planActs(text, track) {
  const said = spoken(text), when = timing(said, track);
  if (!when) return [];
  const found = [];
  for (const r of RULES) for (const m of said.matchAll(r.pattern)) {
    const w = m.groups.w, i = m.index + m[0].indexOf(w), rest = said.slice(i);
    if (r.not?.test(rest)) continue;
    if (r.things && rest.split(' ').slice(1, 3).some((x) => MEASURE.test(x.replace(/[^\w']/g, '')))) continue;
    if (r.name === 'open' && /you're $/i.test(said.slice(0, i))) continue;
    const n = r.number?.(w);
    found.push({ i, at: when(i), rank: r.rank, kind: r.name, n, play: n ? `count_${n}` : r.name });
  }
  // the ones that matter most first; what is too close to one that is kept is left out. Counting on (1, 2, 3) may follow quickly
  const kept = [];
  for (const a of found.sort((x, y) => y.rank - x.rank || x.i - y.i)) {
    if (kept.every((b) => Math.abs(a.at - b.at) >= (a.n && b.n && a.n !== b.n ? IN_A_ROW : LONG.includes((a.at < b.at ? a : b).kind) ? APART : SHORT))) kept.push(a);
  }
  const acts = kept.map((a) => ({ t: Math.max(0, a.at - LEAD[a.kind]), play: a.play }));
  for (const m of said.matchAll(/[^.!?]+[.!?]*/g)) {
    const feel = SAD.test(m[0]) ? 'sorry' : GLAD.test(m[0]) && !TURNED.test(m[0]) && !/\?\s*$/.test(m[0]) ? 'glad' : null;
    if (feel) { const t = when(m.index); acts.push({ t, feel, seconds: Math.max(1.2, Math.min(4, when(Math.min(said.length, m.index + m[0].length)) - t)) }); }
  }
  return acts.map((a) => ({ ...a, t: Math.round(a.t * 1000) / 1000 })).sort((a, b) => a.t - b.t);
}

/** Hands out what is due as the clock of the speech goes on; a restart or a jump is followed. */
export function createActor(text, track) {
  const tracker = new BeatTracker(planActs(text, track), { lead: 0 });
  return {
    get acts() { return tracker.beats; },
    /** @param now what sync.update() gave: { time, active } */
    update(now, avatar) {
      if (!now.active) return;
      for (const a of tracker.poll(now.time)) {
        if (a.feel) avatar.feel?.(a.feel, a.seconds);
        else avatar.play(a.play, { quiet: true })?.catch?.(() => {});
      }
    },
  };
}
