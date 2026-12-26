// The demo passengers know the same places as the page (backend/app/demo.py, world/goals.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GOALS } from '../src/world/goals.js';
test('a demo passenger only wishes for places there are', () => { const py = fs.readFileSync(new URL('../../backend/app/demo.py', import.meta.url), 'utf8'); const list = py.match(/GOALS, WISHES = \(([^)]+)\)/)[1]; assert.deepEqual([...list.matchAll(/"(\w+)"/g)].map((m) => m[1]), Object.keys(GOALS)); });
