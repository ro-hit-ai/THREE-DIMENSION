// The script of a conversation between the two avatars: one line per turn, each starting with who says it.
//   Him: Hi! Have you seen the new studio?
//   Her: I have. The lights are lovely.
// Pure logic, no DOM.

/** Words that mean the man (Character > Male) or the woman (Character > Female) before the colon. */
export const MALE_NAMES = ['him', 'he', 'man', 'male', 'boy', 'm'];
export const FEMALE_NAMES = ['her', 'she', 'woman', 'female', 'girl', 'f', 'w'];
export const MAX_TURNS = 30; // a short scene; every line is a separate request for speech
export const MAX_CHARS = 1000; // what the speech API takes for one line (backend/app/speech.py)

const TAGGED = /^\s*([^:]{1,24}?)\s*:\s*(.*)$/;
const other = (who) => (who === 'male' ? 'female' : 'male');

/**
 * Splits a script into turns. A line starts with who says it and a colon ("Him:", "Her:", or a name). The first two names that are not
 * in the lists above are given to the man and the woman in the order they come, so "Rohith:" and "Priya:" work too. A line without a
 * name is said by the other one than the line before (the first by him). Empty lines are skipped.
 * @returns { turns: [{ who: 'male' | 'female', text, line }], names: { male?, female? } (the names used for each), errors: [string] }
 */
export function parseScript(source, { maxTurns = MAX_TURNS, maxChars = MAX_CHARS } = {}) {
  const turns = [], errors = [], names = {}, given = {}; // given: an unknown name -> who it was given to
  const lines = String(source ?? '').split(/\r?\n/);
  const tagOf = (raw) => { const m = raw.match(TAGGED); return m && !m[2].startsWith('//') ? m : null; }; // "see https://..." has no name
  const aliasOf = (key) => (MALE_NAMES.includes(key) ? 'male' : FEMALE_NAMES.includes(key) ? 'female' : null);
  const taken = new Set(lines.map((raw) => aliasOf(tagOf(raw)?.[1].trim().toLowerCase())).filter(Boolean)); // "Him:" anywhere keeps the man for him
  let last = null;
  lines.forEach((raw, i) => {
    const lineNo = i + 1;
    if (!raw.trim()) return;
    const m = tagOf(raw);
    let who = null, text = raw.trim();
    if (m) {
      const name = m[1].trim(), key = name.toLowerCase();
      who = aliasOf(key) ?? given[key] ?? null;
      if (!who) {
        const free = ['male', 'female'].find((w) => !taken.has(w) && !Object.values(given).includes(w));
        if (!free) { errors.push(`Line ${lineNo}: only two people can talk. "${name}" is a third name.`); return; }
        given[key] = who = free;
      }
      names[who] ??= name;
      text = m[2].trim();
    }
    if (!text) return; // a name with nothing to say
    who ??= last ? other(last) : 'male';
    if (text.length > maxChars) { errors.push(`Line ${lineNo} is too long (${text.length} characters; ${maxChars} at most).`); return; }
    if (turns.length === maxTurns) { const note = `Only the first ${maxTurns} lines are played.`; if (!errors.includes(note)) errors.push(note); return; }
    turns.push({ who, text, line: lineNo });
    last = who;
  });
  return { turns, names, errors };
}

export const SAMPLE_SCRIPT = [
  'Him: Hi! Welcome to the studio.',
  'Her: Thanks! It looks amazing in here.',
  'Him: We built everything ourselves, even the lights.',
  'Her: Really? Even the *lights*?',
  'Him: Every single one. Shall we try a song next?',
].join('\n');
