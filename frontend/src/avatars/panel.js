// "My avatars": whole avatars kept in this browser, to go back to with one click: body, face, hair, clothes. A photo stays where it was stored
// (the backend's folder on this computer); kept here are its number and what was measured on it. docs/MY_AVATARS.md.
import './avatars.css';
import { createKeep } from '../keep.js';

export const MOST = 24;
const tidy = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);

/**
 * @param root an empty element
 * @param capture() -> { kind, spec, look, photo: { id, ... } | null }, how the avatar is now
 * @param portrait() -> a small picture of it (data address)
 * @param show(saved) async -> null, or a line about what could not be shown
 * @param dropPhoto(id) async: deletes a stored photo no avatar needs any more; true when it is gone
 */
export function initMyAvatars(root, { capture, portrait, show, dropPhoto, store = createKeep('avatars') }) {
  root.innerHTML = '<div class="mine-head"><h3>My avatars</h3><button type="button" class="mine-update" hidden></button><button type="button" class="mine-save">Save this one</button></div><ul></ul><p class="hint mine-none">Save an avatar to find it here again, with its face, hair and clothes.</p><p class="hint mine-say" role="status"></p>';
  const list = root.querySelector('ul'), save = root.querySelector('.mine-save'), update = root.querySelector('.mine-update'), status = root.querySelector('.mine-say');
  let saved = [], active = null, asked = null, busy = false; // asked: what waits for a second press
  const say = (msg) => { status.textContent = msg; };
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const uses = (id) => saved.some((s) => s.photo?.id === id);

  function draw() {
    list.replaceChildren(...saved.map((s) => {
      const pick = el('button', { type: 'button', className: 'mine-pick', title: s.name }, el('img', { src: s.picture, alt: '' })), name = el('input', { type: 'text', value: s.name, maxLength: 24 });
      pick.setAttribute('aria-label', `Show ${s.name}`); pick.setAttribute('aria-pressed', String(active === s.id)); name.setAttribute('aria-label', 'Name');
      pick.addEventListener('click', () => choose(s));
      name.addEventListener('change', async () => { s.name = tidy(name.value) || s.name; await store.put(s.id, s); draw(); });
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') name.blur(); });
      const x = el('button', { type: 'button', className: 'mine-remove', textContent: '×' }); x.setAttribute('aria-label', `Remove ${s.name}`); x.addEventListener('click', () => remove(s));
      const li = el('li', {}, pick, name, x);
      if (asked === `remove ${s.id}`) { const yes = el('button', { type: 'button', textContent: 'Remove' }), no = el('button', { type: 'button', textContent: 'Keep' }); yes.addEventListener('click', () => remove(s)); no.addEventListener('click', () => { asked = null; say(''); draw(); }); li.append(el('div', { className: 'mine-sure' }, yes, no)); }
      return li;
    }));
    const a = saved.find((s) => s.id === active); update.hidden = !a; if (a) update.textContent = `Update ${a.name}`;
    save.textContent = a ? 'Save as new' : 'Save this one';
  }
  async function keep(old) {
    if (busy) return;
    if (!old && saved.length >= MOST) { say(`You can keep ${MOST} avatars. Remove one first.`); return; }
    busy = true; asked = null;
    try {
      const n = Math.max(0, ...saved.map((s) => Number(/^Avatar (\d+)$/.exec(s.name)?.[1] ?? 0))) + 1;
      const s = { ...capture(), id: old?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: old?.name ?? `Avatar ${n}`, made: old?.made ?? Date.now(), picture: portrait() };
      if (!(await store.put(s.id, s))) { say('This browser does not keep it (a private window?).'); return; }
      const gone = old?.photo?.id; saved = old ? saved.map((x) => (x.id === s.id ? s : x)) : [...saved, s]; active = s.id;
      say(old ? 'Updated.' : 'Saved. Click the name to change it.'); draw(); if (!old) list.lastElementChild?.scrollIntoView({ block: 'nearest', inline: 'end' });
      if (gone && !uses(gone) && gone !== s.photo?.id) await dropPhoto(gone);
    } finally { busy = false; }
  }
  async function choose(s) {
    if (busy) return;
    const now = capture();
    if (now.photo && !uses(now.photo.id) && asked !== `show ${s.id}`) { asked = `show ${s.id}`; say('The avatar on the stage is from a photo and not saved. Save it, or press again to switch.'); return; }
    busy = true; asked = null; say('');
    try { const missing = await show(s); active = s.id; say(missing ?? ''); draw(); } catch (e) { console.error(e); say(e.message || 'It could not be shown.'); } finally { busy = false; }
  }
  async function remove(s) {
    if (busy) return;
    const last = s.photo && saved.filter((x) => x.photo?.id === s.photo.id).length === 1 && capture().photo?.id !== s.photo.id; // on the stage: the Photo panel still has it, with its own Delete
    if (asked !== `remove ${s.id}`) { asked = `remove ${s.id}`; say(last ? `Remove ${s.name}? Its photo is deleted from this computer too.` : `Remove ${s.name}?`); draw(); return; }
    busy = true; asked = null;
    try { await store.remove(s.id); saved = saved.filter((x) => x !== s); if (active === s.id) active = null; const ok = !last || await dropPhoto(s.photo.id); say(ok ? 'Removed.' : 'Removed, but its photo could not be deleted. Please try again in a moment.'); draw(); } finally { busy = false; }
  }
  save.addEventListener('click', () => keep(null)); update.addEventListener('click', () => keep(saved.find((s) => s.id === active)));
  const ready = store.all().then((all) => { saved = all.filter((s) => s?.id && s.spec && s.look).sort((a, b) => a.made - b.made); draw(); });

  return {
    ready, get saved() { return saved; },
    /** The photo was deleted: what was measured on it and pictures of its face go too. */
    async photoDeleted(id) {
      for (const s of saved.filter((x) => x.photo?.id === id)) { s.photo = null; s.picture = `/ui/kind-${s.kind}.webp`; if (s.spec.hair_style === 'photo') s.spec = { ...s.spec, hair_style: 'short' }; await store.put(s.id, s); }
      draw();
    },
  };
}
