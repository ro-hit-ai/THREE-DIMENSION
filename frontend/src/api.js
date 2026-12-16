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
export const buildFaceTexture = (id) => call(`/api/avatars/${id}/face-texture`, { method: 'POST' });

export const getVoices = () => call('/api/speech/voices');
export const createSpeech = (body) =>
  call('/api/speech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const deleteSpeech = (id) => call(`/api/speech/${id}`, { method: 'DELETE' });
