// The tests: `npm test` runs them all, `npm test -- hair world` only the files with one of these words in their name.
// Each file gets at most 1.5 GB for its lists and objects, and two minutes: a test that runs away once filled the memory of the whole computer (docs/TESTS.md).
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os';
const words = process.argv.slice(2), all = fs.readdirSync(new URL('../test/', import.meta.url)).filter((f) => f.endsWith('.test.js')).sort();
const files = all.filter((f) => !words.length || words.some((w) => f.includes(w)));
if (!files.length) { console.error(`No test file has ${words.join(' or ')} in its name.`); process.exit(1); }
const slow = ['hair.test.js', 'hairphoto.test.js']; files.sort((a, b) => slow.includes(b) - slow.includes(a)); // the longest first, so nobody waits for them at the end
console.log(`${files.length} of ${all.length} test files`);
const room = Math.max(1, Math.min(4, os.availableParallelism() - 1, Math.floor(os.freemem() / 1e9))); // never the whole computer
const run = spawn(process.execPath, ['--test', '--test-timeout=120000', `--test-concurrency=${room}`, ...files.map((f) => `test/${f}`)], {
  cwd: new URL('../', import.meta.url), stdio: 'inherit', env: { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --max-old-space-size=1536`.trim() } });
run.on('exit', (code) => process.exit(code ?? 1));
