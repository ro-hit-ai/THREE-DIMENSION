// Photo upload panel: drop zone / picker, consent, preview with face box, checks list, delete.
import { buildSpec } from './api.js';
import { boxToPercent, pointToPercent, checkView, precheckFile, errorMessage } from './photoview.js';

export function initUploadPanel(root, { onSpec = () => {}, onDeleted = () => {} } = {}) {
  const $ = (sel) => root.querySelector(sel);
  const dropzone = $('#dropzone');
  const input = $('#photo-input');
  const consent = $('#consent');
  const submit = $('#upload-submit');
  const status = $('#upload-status');
  const result = $('#upload-result');
  const preview = $('#preview');
  const img = $('#preview-img');
  const overlay = $('#preview-overlay');
  const checksEl = $('#checks');
  const del = $('#delete-avatar');
  const build = $('#build-avatar');

  let file = null;
  let localUrl = null;
  let avatarId = null;

  function setStatus(text, kind = '') {
    status.textContent = text;
    status.dataset.kind = kind;
  }
  function refresh() {
    submit.disabled = !(file && consent.checked) || !!avatarId;
  }
  function revoke() {
    if (localUrl) URL.revokeObjectURL(localUrl);
    localUrl = null;
  }
  function reset() {
    revoke();
    file = null;
    avatarId = null;
    input.value = '';
    img.removeAttribute('src');
    overlay.replaceChildren();
    checksEl.replaceChildren();
    result.hidden = true;
    del.hidden = true;
    build.hidden = true;
    setStatus('');
    refresh();
  }

  function pick(f) {
    if (!f) return;
    const problem = precheckFile(f);
    if (problem) { setStatus(problem, 'error'); return; }
    reset();
    file = f;
    localUrl = URL.createObjectURL(f);
    img.src = localUrl;
    result.hidden = false;
    setStatus('Photo selected. Tick the consent box, then check and upload.');
    refresh();
  }

  function drawFaces(faces, image) {
    overlay.replaceChildren();
    for (const f of faces) {
      const p = boxToPercent(f.box, image);
      const box = document.createElement('div');
      box.className = 'face-box';
      Object.assign(box.style, { left: `${p.left}%`, top: `${p.top}%`, width: `${p.width}%`, height: `${p.height}%` });
      overlay.appendChild(box);
      for (const pt of Object.values(f.landmarks ?? {})) {
        const q = pointToPercent(pt, image);
        const dot = document.createElement('div');
        dot.className = 'landmark';
        Object.assign(dot.style, { left: `${q.left}%`, top: `${q.top}%` });
        overlay.appendChild(dot);
      }
    }
  }

  function showChecks(checks) {
    checksEl.replaceChildren(...checks.map((c) => {
      const v = checkView(c);
      const li = document.createElement('li');
      li.dataset.status = v.status;
      const badge = document.createElement('span');
      badge.className = 'check-badge';
      badge.textContent = `${v.icon} ${v.word}`; // text, not colour alone
      const text = document.createElement('span');
      const strong = document.createElement('strong');
      strong.textContent = v.label;
      text.append(strong, document.createTextNode(` - ${v.message}`));
      li.append(badge, text);
      return li;
    }));
  }

  async function upload() {
    submit.disabled = true;
    setStatus('Checking the photo...');
    const form = new FormData();
    form.append('consent', consent.checked ? 'true' : 'false');
    form.append('file', file);
    let res, body;
    try {
      res = await fetch('/api/avatars', { method: 'POST', body: form });
      body = await res.json().catch(() => null);
    } catch {
      setStatus('Could not reach the backend. Is it running?', 'error');
      refresh();
      return;
    }
    if (body?.faces && body?.image) { drawFaces(body.faces, body.image); }
    if (body?.checks) showChecks(body.checks);
    if (res.status === 201) {
      avatarId = body.id;
      // Show the stored (rotated, metadata-free) copy so what you see is what is kept.
      revoke();
      img.src = body.photo_url;
      del.hidden = false;
      build.hidden = false;
      setStatus('Photo accepted and saved on this computer.', 'ok');
    } else {
      setStatus(errorMessage(body, res.status), 'error');
    }
    refresh();
  }

  async function remove() {
    if (!avatarId) return;
    del.disabled = true;
    try {
      const res = await fetch(`/api/avatars/${avatarId}`, { method: 'DELETE' });
      if (res.status !== 204 && res.status !== 404) throw new Error(String(res.status));
      const gone = avatarId;
      reset();
      onDeleted(gone);
      setStatus('Photo deleted.', 'ok');
    } catch {
      setStatus('Could not delete the photo. Try again.', 'error');
    } finally {
      del.disabled = false;
    }
  }

  async function buildAvatar() {
    if (!avatarId) return;
    build.disabled = true;
    setStatus('Measuring the photo...');
    const r = await buildSpec(avatarId);
    build.disabled = false;
    if (r.ok) {
      setStatus('Avatar built from your photo. You can fine-tune it in the Character panel.', 'ok');
      onSpec({ id: avatarId, ...r.body });
    } else {
      setStatus(errorMessage(r.body, r.status), 'error');
    }
  }

  input.addEventListener('change', () => pick(input.files[0]));
  consent.addEventListener('change', refresh);
  submit.addEventListener('click', upload);
  del.addEventListener('click', remove);
  build.addEventListener('click', buildAvatar);
  for (const ev of ['dragenter', 'dragover']) {
    dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add('drag'); });
  }
  for (const ev of ['dragleave', 'drop']) {
    dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove('drag'); });
  }
  dropzone.addEventListener('drop', (e) => pick(e.dataTransfer.files[0]));
  // Keep the box aligned if the layout changes size: boxes use percentages of the image, so nothing to do.
  refresh();
}
