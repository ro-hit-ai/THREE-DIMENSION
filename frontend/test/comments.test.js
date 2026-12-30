// No comment swallows code: in these long lines a comment put in the middle silently switched off what stood after it (twice, December 2026).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const SRC = new URL('../src/', import.meta.url), CODE = /(?:^|[\s;}])(?:const|let) [\w{[][^;]*=.*;|[\w\])] [-+*/|&?]*= [^;]*;|\b(?:if|for|while) \([^;]*\) [^;]*;|[\w)]\([^;]*\);|\w\+\+;/;
/** What stands after // in a line, outside of quotes. */
export function commentOf(line) { let quote = ''; for (let i = 0; i < line.length; i++) { const c = line[i]; if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; } else if (c === '"' || c === "'" || c === '`') quote = c; else if (c === '/' && line[i + 1] === '/' && line[i - 1] !== ':' && line[i - 1] !== '\\') return line.slice(i + 2); } return null; }

test('after code, a comment holds words, not more code', () => {
  assert.match(commentOf("a = 1; // so that b = 2;"), CODE); assert.match(commentOf('a[i] = 1; // the room belief[i] = sure[i] ? 3 : 0;'), CODE); assert.doesNotMatch(commentOf("a = 'http://x'; // what it is; and why"), CODE);
  const bad = []; // \n: a shader's text, not a comment of ours
  for (const f of fs.readdirSync(SRC, { recursive: true })) if (/\.js$/.test(f)) fs.readFileSync(new URL(f, SRC), 'utf8').split('\n').forEach((l, i) => { if (/^\s*(\/\/|\*|\/\*)/.test(l)) return; const c = commentOf(l); if (c && !c.includes('\\n') && CODE.test(c)) bad.push(`${f}:${i + 1}:${c.slice(0, 160)}`); });
  assert.deepEqual(bad, []);
});
