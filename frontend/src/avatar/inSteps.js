// A look put on a body a piece at a time, so the page can answer in between: the body, then the face, then the hair. Each piece takes some tenths of a second on a laptop.
export const breath = () => new Promise((r) => setTimeout(r));
export const inSteps = (spec) => { const bare = { ...spec, hair_style: 'bald', facial_hair: 'none' }; return [{ ...bare, ready_face: '' }, bare, spec]; };
/** Builds a body: build (spec) -> avatar. It wears the whole spec when this resolves. */
export async function buildInSteps(build, spec) {
  const [first, ...rest] = inSteps(spec), avatar = build(first);
  for (const s of rest) { await breath(); avatar.applySpec(s); }
  await breath(); return avatar;
}

/** One after the other, never two at once: many people who come into view together would hold the page up for all of them. make () -> promise. */
export function createQueue() {
  let last = Promise.resolve();
  return (make) => { const mine = last.then(make); last = mine.catch(() => {}).then(breath); return mine; };
}
