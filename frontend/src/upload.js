// Photo upload panel: drop zone / picker, consent, preview with face box, checks list, delete.
import { buildSpec, measureSide } from './api.js';
import { boxToPercent, containRect, cropSquare, pointToPercent, checkView, precheckFile, errorMessage } from './photoview.js';

export function initUploadPanel(root, { onSpec = () => {}, onDeleted = () => {}, onSide = () => {}, onBuild = () => {}, onBuildFailed = () => {} } = {}) {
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
  const thumb = $('#face-thumb'), thumbFig = $('#face-thumb-fig'), thumbCap = $('#face-thumb-cap');
  const sideRow = $('#side-row'), side = $('#side-input'), sideStatus = $('#side-status'), sideClear = $('#side-clear');
  let lastFaces = null, lastImage = null;

  let file = null;
  let localUrl = null;
  let avatarId = null;

  function setStatus(text, kind = '') {
    status.textContent = text;
    status.dataset.kind = kind;
  }
  function setSide(text, kind = '') {
    sideStatus.textContent = text;
    sideStatus.dataset.kind = kind;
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
    lastFaces = lastImage = null;
    thumbFig.hidden = true;
    checksEl.replaceChildren();
    result.hidden = true;
    del.hidden = true;
    build.hidden = true;
    sideRow.hidden = sideClear.hidden = true;
    side.value = '';
    setSide('');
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

  // The photo is shown whole (object-fit: contain), so the overlay is sized to the rectangle the photo really occupies.
  function fitOverlay() {
    const r = containRect(img.naturalWidth, img.naturalHeight, preview.clientWidth, preview.clientHeight);
    Object.assign(overlay.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  }
  function drawThumb() {
    const f = lastFaces?.[0];
    thumbFig.hidden = !f || !img.naturalWidth;
    if (thumbFig.hidden) return;
    const image = { width: img.naturalWidth, height: img.naturalHeight };
    // the box is in the pixels of the image the server measured; the displayed image has the same shape, so scale if needed
    const k = image.width / lastImage.width;
    const box = f.box.map((v) => v * k);
    const c = cropSquare(box, image);
    const ctx = thumb.getContext('2d');
    ctx.clearRect(0, 0, thumb.width, thumb.height);
    ctx.drawImage(img, c.sx, c.sy, c.sw, c.sh, 0, 0, thumb.width, thumb.height);
    const q = (px, py) => [((px * k - c.sx) / c.sw) * thumb.width, ((py * k - c.sy) / c.sh) * thumb.height];
    ctx.strokeStyle = f.confident === false ? '#f59e0b' : '#22c55e';
    ctx.lineWidth = 2;
    const [bx, by] = q(f.box[0], f.box[1]);
    ctx.strokeRect(bx, by, (f.box[2] * k / c.sw) * thumb.width, (f.box[3] * k / c.sh) * thumb.height);
    ctx.fillStyle = '#ef4444';
    for (const pt of Object.values(f.landmarks ?? {})) { const [px, py] = q(pt[0], pt[1]); ctx.fillRect(px - 2, py - 2, 4, 4); }
    thumbFig.dataset.confident = String(f.confident !== false);
    thumbCap.textContent = f.confident === false ? `Not sure this is a face (${Math.round(f.box[2])} px wide)` : `Detected face (${Math.round(f.box[2])} px wide)`;
  }
  img.addEventListener('load', () => { fitOverlay(); drawThumb(); });
  new ResizeObserver(fitOverlay).observe(preview);

  function drawFaces(faces, image) {
    lastFaces = faces; lastImage = image;
    drawThumb();
    fitOverlay();
    overlay.replaceChildren();
    for (const f of faces) {
      const p = boxToPercent(f.box, image);
      const box = document.createElement('div');
      box.className = f.confident === false ? 'face-box doubtful' : 'face-box';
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
    // the photo reveal (living/reveal.js). Straight after the upload the stored photo is still loading: wait for it, but not with the measuring
    let measuring = true;
    const photo = { image: img, landmarks: lastFaces?.[0]?.landmarks, size: lastImage };
    if (img.complete && img.naturalWidth) onBuild(photo); else img.decode().then(() => { if (measuring) onBuild(photo); }, () => {});
    const r = await buildSpec(avatarId);
    measuring = false;
    build.disabled = false;
    if (r.ok) {
      setStatus('Avatar built from your photo. You can fine-tune it in the Character panel.', 'ok');
      onSpec({ id: avatarId, ...r.body });
      sideRow.hidden = false;
    } else {
      onBuildFailed();
      setStatus(errorMessage(r.body, r.status), 'error');
    }
  }

  async function addSide() {
    const f = side.files[0], id = avatarId;
    if (!f || !id) return;
    const problem = !consent.checked ? 'Tick the consent box first: it covers this photo too.' : precheckFile(f);
    if (problem) { side.value = ''; setSide(problem, 'error'); return; }
    side.disabled = true;
    setSide('Measuring the profile...');
    const r = await measureSide(id, f);
    side.disabled = false;
    side.value = '';
    if (avatarId !== id) return; // the photo was deleted or replaced meanwhile
    if (!r.ok) { setSide(errorMessage(r.body, r.status), 'error'); return; }
    if (!r.body.profile) { setSide(`The profile could not be used: ${r.body.reason}.`, 'error'); return; } // an earlier side photo stays in use
    onSide(id, r.body.profile);
    sideClear.hidden = false;
    setSide('Profile used: nose, lips and chin follow your side photo.', 'ok');
  }
  /** A photo stored before is on the avatar again (My avatars): it is shown here, with its Delete button. info: api.getAvatarInfo's. */
  function adopt(info) {
    reset();
    avatarId = info.id; img.src = info.photo_url; result.hidden = false;
    drawFaces(info.faces, info.image); showChecks(info.checks);
    del.hidden = build.hidden = sideRow.hidden = false;
    setStatus('The photo of the avatar on the stage.');
    refresh();
  }
  side.addEventListener('change', addSide);
  sideClear.addEventListener('click', () => { onSide(avatarId, null); sideClear.hidden = true; setSide('Side photo removed.'); });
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
  const api = { adopt };
  // Keep the box aligned if the layout changes size: boxes use percentages of the image, so nothing to do.
  refresh();
  return api;
}
