/** Who a link of scripts/dating_pair.py is for ("#id.key"), or null. No DOM, so the tests run it. */
export function testPerson(hash) {
  const m = /^#([0-9a-f]{32})\.([\w-]{20,100})$/.exec(hash ?? '');
  return m && { id: m[1], key: m[2] };
}
