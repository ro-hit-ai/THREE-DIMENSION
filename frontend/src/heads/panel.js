// The "3D head from a video" panel: upload the video of a head turning (it is checked here), add the head file the GPU build made
// from it, and show a head on the stage. The build itself runs elsewhere (gpu/, docs/HEAD_3D.md).
import { deleteHead, importHead, listHeads, putHeadModel, uploadHeadVideo } from '../api.js';
import { parseHead } from './format.js';

const VIDEO_TYPES = /\.(mp4|mov|m4v|webm|mkv)$/i;

/** One line per check, as the photo checks are shown. */
export function checkLines(checks = []) {
  const word = { pass: 'OK', warn: 'Advice', fail: 'Problem', skip: '-' };
  return checks.map((c) => ({ status: c.status, badge: word[c.status] ?? c.status, text: `${c.label}: ${c.message}` }));
}

/** A short description of a head for the list. */
export function describeHead(h, now = new Date()) {
  const when = new Date(h.created_at);
  const sameDay = when.toDateString() === now.toDateString();
  const at = sameDay ? when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : when.toLocaleDateString();
  if (h.model) return `Head from ${at}: ready, ${h.model.splats.toLocaleString()} splats, ${h.model.size_mb} MB`;
  const secs = h.capture?.video?.duration_s;
  return `Video from ${at}${secs ? ` (${Math.round(secs)} s)` : ''}: waiting for the built head file`;
}

export function initHeadPanel(root, { onShow, onHide, showing }) {
  const $ = (sel) => root.querySelector(sel);
  const video = $('#head-video'), file = $('#head-file'), consent = $('#head-consent');
  const status = $('#head-status'), checksEl = $('#head-checks'), list = $('#head-list'), back = $('#head-back');
  let heads = [];
  let attachTo = null; // a head waiting for its built file
  let busy = false;

  const say = (text, kind = '') => { status.textContent = text; status.dataset.kind = kind; };

  function showChecks(checks) {
    checksEl.replaceChildren(...checkLines(checks).map((c) => {
      const li = document.createElement('li');
      li.dataset.status = c.status;
      const b = document.createElement('span'); b.className = 'check-badge'; b.textContent = c.badge;
      const t = document.createElement('span'); t.textContent = c.text;
      li.append(b, t);
      return li;
    }));
  }

  function button(label, onClick, extra = '') {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; if (extra) b.className = extra;
    b.addEventListener('click', onClick);
    return b;
  }

  function render() {
    back.hidden = !showing();
    list.replaceChildren(...heads.map((h) => {
      const li = document.createElement('li');
      const p = document.createElement('p');
      p.textContent = describeHead(h);
      const row = document.createElement('div');
      row.className = 'row';
      if (h.model) row.append(button(showing() === h.id ? 'Showing' : 'Show', () => show(h)));
      row.append(button(h.model ? 'Replace head file' : 'Add head file', () => { attachTo = h.id; file.click(); }));
      if (h.capture?.checks?.length) row.append(button('Checks', () => showChecks(h.capture.checks)));
      row.append(button('Delete', () => remove(h), 'danger'));
      li.append(p, row);
      if (h.model?.licence_note) {
        const n = document.createElement('small');
        n.textContent = h.model.licence_note;
        li.append(n);
      }
      return li;
    }));
  }

  async function refresh() {
    const r = await listHeads();
    if (!r.ok) {
      say(r.status === 404 ? 'The backend is older than this page: restart it to use 3D heads.' : (r.body?.error?.message ?? 'Could not list the heads.'), 'error');
      return;
    }
    heads = r.body.heads;
    render();
  }

  async function show(h) {
    if (busy) return;
    busy = true;
    say('Loading the head...');
    try {
      const res = await fetch(h.model_url, { cache: 'no-store' });
      if (!res.ok) throw new Error('The head file could not be loaded.');
      const head = parseHead(await res.arrayBuffer());
      onShow(head, h.id);
      say(`Showing the head (${head.splats.binding.length.toLocaleString()} splats). Drag to turn it; Speak works as usual.`, 'ok');
    } catch (e) {
      say(e.message, 'error');
    } finally {
      busy = false;
      render();
    }
  }

  async function remove(h) {
    if (!window.confirm('Delete this head, and its video if there is one? This cannot be undone.')) return;
    const r = await deleteHead(h.id);
    if (!r.ok && r.status !== 404) { say(r.body?.error?.message ?? 'Could not delete it.', 'error'); return; }
    if (showing() === h.id) onHide();
    checksEl.replaceChildren();
    say('Deleted.');
    refresh();
  }

  video.addEventListener('change', async () => {
    const f = video.files?.[0];
    video.value = '';
    if (!f) return;
    if (!VIDEO_TYPES.test(f.name)) { say('Choose a video file: MP4 or MOV from a phone or camera, or WebM.', 'error'); return; }
    if (!consent.checked) { say('Tick the box above first.', 'error'); return; }
    say(`Uploading and checking ${f.name} (${(f.size / 1e6).toFixed(0)} MB)...`);
    checksEl.replaceChildren();
    const r = await uploadHeadVideo(f);
    if (r.body?.checks) showChecks(r.body.checks);
    else if (r.body?.capture?.checks) showChecks(r.body.capture.checks);
    if (!r.ok) { say(r.body?.error?.message ?? 'The video was not accepted.', 'error'); return; }
    say('The video is kept on this computer. Next: build the head from it on a computer with an NVIDIA graphics card (see the guide), then add the head file here.', 'ok');
    refresh();
  });

  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    const id = attachTo; attachTo = null;
    if (!f) return;
    if (!consent.checked) { say('Tick the box above first.', 'error'); return; }
    try { // check it here first, so a wrong file gets a clear reason without uploading it
      parseHead(await f.arrayBuffer());
    } catch (e) {
      say(e.message, 'error');
      return;
    }
    say('Adding the head file...');
    const r = id ? await putHeadModel(id, f) : await importHead(f);
    if (!r.ok) { say(r.body?.error?.message ?? 'The head file was not accepted.', 'error'); return; }
    await refresh();
    show(r.body);
  });

  $('#head-import').addEventListener('click', () => { attachTo = null; file.click(); });
  back.addEventListener('click', () => { onHide(); say(''); render(); });
  root.addEventListener('toggle', () => { if (root.open) refresh(); });
  return { refresh, render };
}
