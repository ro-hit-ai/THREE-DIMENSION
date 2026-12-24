// The sheet on a phone (src/ui/sheet.js), and that every file means the same screens by "a phone or an upright tablet".
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const at = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const { CLOSES, LOW, SHEET, restAt } = await import(`data:text/javascript,${encodeURIComponent(at('src/ui/sheet.js').replace("import './responsive.css';", ''))}`);

test('a sheet let go comes to rest at the nearest height, and a flick goes on', () => {
  const s = { usual: 350, full: 620 };
  assert.deepEqual([CLOSES - 1, LOW + 10, 340, 600].map((h) => restAt(h, s)), ['closed', 'low', 'usual', 'full']);
  assert.equal(restAt(360, { ...s, speed: 1.2 }), 'full'); assert.equal(restAt(340, { ...s, speed: -1.5 }), 'closed');
});

test('every file has the same border between the drawer at the side and the sheet', () => {
  for (const f of ['src/style.css', 'src/ui/home.css', 'src/world/world.css', 'src/living/living.css', 'src/chat/chat.css', 'src/present/panel.js', 'src/ui/shell.js']) {
    const text = at(f); assert.ok(text.includes(SHEET), f); assert.doesNotMatch(text, /max-width: 760px\) and \(orientation: portrait/, f);
  }
});
