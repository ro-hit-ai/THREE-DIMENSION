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
