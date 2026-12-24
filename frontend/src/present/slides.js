// The presenter's text: what is on each slide and what is said with it. Pure logic (no page).
//
//   # Our new shop              the title of the slide
//   - Open every day            a point on the slide
//   [picture: shop.jpg]         a picture that was added
//   We open on Monday, and...   what the avatar says (without it: the title and the points)
//
// An empty line begins the next slide. A slide of plain sentences shows the first one large.
export const MAX_SAY = 900; // characters in one voice file (the backend takes 1000)
export const SAMPLE = `# Meet your presenter
- Paste a text
- Add your pictures
- Press Play
Hello, and welcome! I can explain anything you write here, with slides beside me.

# How it works
- One empty line, one new slide
- A line with # is the title
- Lines with - are the points
It is simple. Every empty line begins a new slide. The rest is what I say.

# Ready?
Change this text, press Play, and save it as a video when you like it. Thank you!`;

const PICTURE = /^\[picture:\s*(.+?)\s*\]$/i, TITLE = /^#{1,3}\s+(.+)$/, POINT = /^(?:[-•*–]|\d{1,2}[.)])\s+(.+)$/;
export const pictureLine = (name) => `[picture: ${name}]`;
export const sentences = (text) => text.match(/[^.!?…]+(?:[.!?…]+["”’)]*|$)(?:\s+|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
const end = (s) => (/[.!?…:]$/.test(s) ? s : `${s}.`);

/** Cuts words into pieces of at most `most` characters, between sentences where it can. */
export function chunks(text, most = MAX_SAY) {
  const out = []; let now = '';
  const add = (part) => { if (now && now.length + 1 + part.length > most) { out.push(now); now = ''; } now = now ? `${now} ${part}` : part; };
  for (const s of sentences(text)) if (s.length <= most) add(s); else for (const word of s.split(/\s+/)) add(word.slice(0, most));
  if (now) out.push(now);
  return out;
}

/** @returns [{ title, points: [], picture: name | null, statement: text | null, say, spoken: how many points are said one by one (0: none) }] */
export function readSlides(text) {
  const blocks = [[]];
  for (const raw of String(text ?? '').split(/\r?\n/)) { const line = raw.trim(); if (!line || /^-{3,}$/.test(line)) { if (blocks.at(-1).length) blocks.push([]); } else blocks.at(-1).push(line); }
  if (!blocks.at(-1).length) blocks.pop();
  return blocks.map((lines) => {
    const s = { title: null, points: [], picture: null, statement: null, say: '', spoken: 0 }, words = [];
    for (const [i, line] of lines.entries()) {
      const p = PICTURE.exec(line), t = TITLE.exec(line), o = POINT.exec(line);
      if (p) s.picture = p[1];
      else if (t && !s.title) s.title = t[1];
      else if (o) s.points.push(o[1]);
      else if (i === 0 && !s.title && lines.length > 1 && line.length <= 60 && !/[.!?,;:…]$/.test(line)) s.title = line; // a short first line without a full stop is a heading
      else words.push(t ? t[1] : line);
    }
    s.say = words.join(' ').replace(/\s+/g, ' ').trim();
    if (!s.title && !s.points.length && !s.picture && s.say) s.statement = sentences(s.say)[0];
    if (!s.say) { s.spoken = s.points.length; s.say = [s.title, ...s.points].filter(Boolean).map(end).join(' '); }
    return s;
  });
}

/** How many points show when `done` (0..1) of the words has been said: each comes just before it is spoken. Points that are not read out come one after another in the first half. */
export function pointsAt(slide, done) {
  const n = slide.points.length; if (!n) return 0;
  if (!slide.spoken) return Math.min(n, 1 + Math.floor((done / 0.5) * n));
  const parts = [slide.title, ...slide.points].filter(Boolean).map((p) => end(p).length + 6), all = parts.reduce((a, b) => a + b, 0); // 6: the pause after a sentence
  let at = slide.title ? parts[0] : 0, shown = 0;
  for (const len of parts.slice(slide.title ? 1 : 0)) { if (done * all < at - 3) break; shown++; at += len; }
  return shown;
}

/** Adds a picture to the slide the cursor is in (or to a new slide at the end, when that one has a picture already). */
export function addPicture(text, name, at = text.length) {
  const before = text.slice(0, at), start = before.lastIndexOf('\n\n') < 0 ? 0 : before.lastIndexOf('\n\n') + 2, next = text.indexOf('\n\n', at), stop = next < 0 ? text.length : next;
  const block = text.slice(start, stop);
  if (block.trim() && !/^\[picture:/im.test(block)) {
    const lines = block.replace(/\s+$/, '').split('\n'), title = lines[0]?.trim(), first = TITLE.test(title) || (lines.length > 1 && title.length <= 60 && !/[.!?,;:…]$/.test(title)) ? 1 : 0;
    lines.splice(first, 0, pictureLine(name));
    return text.slice(0, start) + lines.join('\n') + text.slice(stop);
  }
  return `${text.replace(/\s+$/, '')}${text.trim() ? '\n\n' : ''}${pictureLine(name)}`;
}

/** Where the avatar, the screen and the camera stand, for a picture of this shape (width / height). Metres; the camera sees 40 degrees upwards. */
export function layout(aspect, height = 1) {
  const wide = aspect >= 1.05, tan = Math.tan((20 * Math.PI) / 180);
  if (wide) {
    const far = Math.max(0.86 / tan, 1.66 / (tan * aspect));
    return { wide, avatar: { x: -1.08, turn: 0.2 }, screen: { x: 0.56, y: 1.36, z: -0.25, width: 2.12, turn: -0.1 }, look: [0.02, 1.27, 0], far };
  }
  const top = 1.92 * height, w = 1.92, h = w * (9 / 16), low = 0.62, high = top + 0.1 + h + 0.12;
  return { wide, avatar: { x: 0, turn: 0 }, screen: { x: 0, y: top + 0.1 + h / 2, z: -0.3, width: w, turn: 0 }, look: [0, (low + high) / 2, 0], far: Math.max((high - low) / 2 / tan, 1.06 / (tan * aspect)) };
}
