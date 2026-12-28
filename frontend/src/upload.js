// Photo panel: choose a photo and tick the consent box, in any order; then it is checked, stored and built by itself. Preview with face box, checks list, delete.
// Nothing is sent before the tick, and a tick is for one photo: once a photo was stored, the next one needs its own.
import { OFFLINE } from './ui/trouble.js';
import { FRIENDS } from './friends.js';
import { buildSpec, deleteAvatarPhoto, measureSide, sendPhoto } from './api.js';
import { boxToPercent, containRect, cropSquare, pointToPercent, checkView, precheckFile, errorMessage } from './photoview.js';

/** What an invited friend agrees to. */
export const CONSENT_FRIENDS = 'This is a photo of me, or I have the person\'s permission. I agree it goes over the internet, through ngrok, to the computer of the friend who invited me, to make an avatar. It is not kept there; the finished face stays in this browser.';

export function initUploadPanel(root, { onSpec = () => {}, onDeleted = () => {}, onSide = () => {}, onBuild = () => {}, onBuildFailed = () => {}, friends = FRIENDS } = {}) {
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

  if (friends) { // the photo is measured on another computer and not kept there (friendPhotos.js)
    $('#consent-text').textContent = CONSENT_FRIENDS; $('#photo-sizes').textContent = 'JPG, PNG or WebP, one face looking at the camera'; del.textContent = 'Remove my face';
  }
  let file = null;
  let localUrl = null;
  let avatarId = null;
  let working = false; // from sending the photo until the avatar is there: nothing else may be picked or deleted
  const checksBox = $('#checks-box'), checksSum = $('#checks-sum');

  function setStatus(text, kind = '') {
    status.textContent = text;
    status.dataset.kind = kind;
  }
  function setSide(text, kind = '') {
    sideStatus.textContent = text;
    sideStatus.dataset.kind = kind;
  }
  /** The button is only there to try again, when the photo could not be sent. */
  function refresh() {
    submit.disabled = working || !(file && consent.checked) || !!avatarId;
    for (const x of [input, consent, del, build, side]) x.disabled = working;
    dropzone.classList.toggle('busy', working);
  }
  /** Both are there: off it goes. */
  function start() {
    if (file && consent.checked && !avatarId && !working) return upload();
    if (file && !avatarId && !consent.checked) setStatus('Tick the box above and your avatar builds itself.');
    refresh();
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
    checksEl.replaceChildren(); checksBox.hidden = true;
    submit.hidden = true;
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
    if (!f || working) return;
    const problem = precheckFile(f, friends ? 40 : 10); // a friend's browser makes it smaller before it is sent
    if (problem) { input.value = ''; setStatus(problem, 'error'); return; }
    if (avatarId) consent.checked = false;
    reset();
    file = f;
    localUrl = URL.createObjectURL(f);
    img.src = localUrl;
    result.hidden = false;
    return start();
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
    const bad = checks.some((c) => c.status === 'fail'), tips = checks.filter((c) => c.status === 'warn').length;
    checksBox.hidden = !checks.length; checksBox.open = bad; // what went wrong is in sight; tips wait until somebody wants them
    checksSum.textContent = bad ? 'What to change' : tips ? `${tips} ${tips === 1 ? 'tip' : 'tips'} for a better photo` : 'About this photo';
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
    working = true; submit.hidden = true; refresh();
    setStatus('Checking your photo...', 'busy');
    const res = await sendPhoto(file, consent.checked), body = res.body;
    if (!res.status) {
      working = false; submit.hidden = false; refresh();
      setStatus(OFFLINE, 'error');
      return;
    }
    if (body?.faces && body?.image) { drawFaces(body.faces, body.image); }
    if (body?.checks) showChecks(body.checks);
    if (res.status === 201) {
      avatarId = body.id;
      // Show the stored (rotated, metadata-free) copy so what you see is what is kept. (An invited friend's photo is stored nowhere: it stays the one they chose.)
      if (body.photo_url) { revoke(); img.src = body.photo_url; }
      del.hidden = false;
      build.hidden = false;
      await buildAvatar();
      return;
    }
    working = false; submit.hidden = res.status < 500; refresh(); // the photo itself was refused: the same one again does not help
    setStatus(errorMessage(body, res.status), 'error');
  }

  async function remove() {
    if (!avatarId || working) return;
    del.disabled = true;
    try {
      const res = await deleteAvatarPhoto(avatarId);
      if (res.status !== 204 && res.status !== 404) throw new Error(String(res.status));
      const gone = avatarId;
      reset();
      onDeleted(gone);
      setStatus(friends ? 'Your face is gone from this browser.' : 'Photo deleted.', 'ok');
    } catch {
      setStatus('Could not delete the photo. Try again.', 'error');
    } finally {
      del.disabled = false;
    }
  }

  async function buildAvatar() {
    if (!avatarId) return;
    working = true; refresh();
    setStatus('Building your avatar...', 'busy');
    // the photo reveal (living/reveal.js). Straight after the upload the stored photo is still loading: wait for it, but not with the measuring
    let measuring = true;
    const photo = { image: img, landmarks: lastFaces?.[0]?.landmarks, size: lastImage };
    if (img.complete && img.naturalWidth) onBuild(photo); else img.decode().then(() => { if (measuring) onBuild(photo); }, () => {});
    const r = await buildSpec(avatarId);
    measuring = false;
    working = false; refresh();
    if (r.ok) {
      setStatus(friends ? 'Your avatar is ready. Only you see your photo face; others see its shape, skin and hair.' : 'Your avatar is ready. Change the hair, clothes and more in Character and Style.', 'ok');
      onSpec({ id: avatarId, ...r.body });
      sideRow.hidden = false;
    } else {
      onBuildFailed();
      setStatus(`Your photo is stored, but the avatar could not be built. ${errorMessage(r.body, r.status)}`, 'error');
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
    setStatus(friends ? 'The face of the avatar on the stage. Only this browser has it.' : 'The photo of the avatar on the stage.');
    refresh();
  }
  side.addEventListener('change', addSide);
  sideClear.addEventListener('click', () => { onSide(avatarId, null); sideClear.hidden = true; setSide('Side photo removed.'); });
  input.addEventListener('change', () => pick(input.files[0]));
  consent.addEventListener('change', start);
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
