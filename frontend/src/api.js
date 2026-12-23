// Small fetch helpers. Every call resolves to { ok, status, body } and never throws on HTTP errors.
async function call(url, opts) {
  let res;
  try {
    res = await fetch(url, opts);
  } catch {
    return { ok: false, status: 0, body: { error: { message: 'Could not reach the backend. Is it running?' } } };
  }
  let body = null;
  try { body = await res.json(); } catch { /* 204 or non-JSON */ }
  return { ok: res.ok, status: res.status, body };
}

export const buildSpec = (id) => call(`/api/avatars/${id}/spec`, { method: 'POST' });
export const saveSpec = (id, spec) =>
  call(`/api/avatars/${id}/spec`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(spec) });
export const measureSide = (id, file) => {
  const form = new FormData();
  form.append('consent', 'true'); // only called with the consent box ticked
  form.append('file', file);
  return call(`/api/avatars/${id}/side-photo`, { method: 'POST', body: form });
};
export const buildFaceTexture = (id) => call(`/api/avatars/${id}/face-texture`, { method: 'POST' });

export const getVoices = () => call('/api/speech/voices');
export const createSpeech = (body) =>
  call('/api/speech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const deleteSpeech = (id) => call(`/api/speech/${id}`, { method: 'DELETE' });

// The talking photo (optional; docs/TALKING_PHOTO.md).
export const getTalkingStatus = () => call('/api/talking/status');
export const createTalkingJob = (body) =>
  call('/api/talking/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const getTalkingJob = (id) => call(`/api/talking/jobs/${id}`, { cache: 'no-store' });
export const deleteTalkingJob = (id) => call(`/api/talking/jobs/${id}`, { method: 'DELETE' });
export async function fetchBlob(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error('the finished video could not be fetched');
  return res.blob();
}
// ---- photo-real 3D heads (docs/HEAD_3D.md) ----
export const listHeads = () => call('/api/heads');
const fileForm = (file, consent = true) => {
  const form = new FormData();
  if (consent) form.append('consent', 'true'); // only called with the consent box ticked
  form.append('file', file);
  return form;
};
export const uploadHeadVideo = (file) => call('/api/heads', { method: 'POST', body: fileForm(file) });
export const importHead = (file) => call('/api/heads/import', { method: 'POST', body: fileForm(file) });
export const putHeadModel = (id, file) => call(`/api/heads/${id}/model`, { method: 'PUT', body: fileForm(file, false) });
export const deleteHead = (id) => call(`/api/heads/${id}`, { method: 'DELETE' });
// ---- AI chat: the avatar answers with a language model (docs/AI_CHAT.md) ----
export const getChatStatus = () => call('/api/chat/status', { cache: 'no-store' });
export const sendChat = (body) =>
  call('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
