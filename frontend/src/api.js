// Small fetch helpers. Every call resolves to { ok, status, body } and never throws on HTTP errors.
import { OFFLINE } from './ui/trouble.js';
import { FRIENDS } from './friends.js';
import { createFriendPhotos } from './friendPhotos.js';
async function call(url, opts) {
  let res;
  try {
    res = await fetch(url, opts);
  } catch {
    return { ok: false, status: 0, body: { error: { message: OFFLINE } } };
  }
  let body = null;
  try { body = await res.json(); } catch { /* 204 or non-JSON */ }
  return { ok: res.ok, status: res.status, body };
}

/** On the page for invited friends a photo is measured once and not kept by the backend: this browser has what came of it (friendPhotos.js). Elsewhere null. */
export const friendPhotos = FRIENDS ? createFriendPhotos({ post: (blob) => call('/api/photo-avatar', { method: 'POST', headers: { 'Content-Type': 'image/jpeg', 'X-Consent': 'true' }, body: blob }) }) : null; // only called with the consent box ticked
/** A new photo -> 201 and { id, photo_url, image, faces, checks }. */
export const sendPhoto = (file, consent) => {
  if (friendPhotos) return friendPhotos.send(file);
  const form = new FormData();
  form.append('consent', consent ? 'true' : 'false');
  form.append('file', file);
  return call('/api/avatars', { method: 'POST', body: form });
};
/** What is stored about a photo: { id, photo_url, image, faces, checks }. */
export const getAvatarInfo = (id) => (friendPhotos ? friendPhotos.info(id) : call(`/api/avatars/${id}`, { cache: 'no-store' }));
export const deleteAvatarPhoto = (id) => (friendPhotos ? friendPhotos.remove(id) : call(`/api/avatars/${id}`, { method: 'DELETE' }));
export const buildSpec = (id) => (friendPhotos ? friendPhotos.spec(id) : call(`/api/avatars/${id}/spec`, { method: 'POST' }));
export const saveSpec = (id, spec) => (friendPhotos ? Promise.resolve({ ok: true, status: 200, body: null }) : // main.js keeps it with the avatar
  call(`/api/avatars/${id}/spec`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(spec) }));
export const measureSide = (id, file) => {
  const form = new FormData();
  form.append('consent', 'true'); // only called with the consent box ticked
  form.append('file', file);
  return call(`/api/avatars/${id}/side-photo`, { method: 'POST', body: form });
};
export const buildFaceTexture = (id) => (friendPhotos ? friendPhotos.face(id) : call(`/api/avatars/${id}/face-texture`, { method: 'POST' }));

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
/** Loads a model on this computer, so the first answer does not wait for it. */
export const warmChat = (body) => call('/api/chat/warm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
/**
 * Asks the model and hands over each sentence as soon as it is written: onPart({ text, mood, reaction }); mood and reaction come with the first.
 * @returns like sendChat: { ok, status, body: { text, mood, reaction } } with the whole answer, or the error
 */
export async function streamChat(body, { onPart = () => {}, signal } = {}) {
  const parts = [], whole = () => ({ text: parts.map((p) => p.text).join(' '), mood: parts[0]?.mood ?? null, reaction: parts[0]?.reaction ?? null });
  const failed = (message, status = 0) => ({ ok: false, status, body: { error: { message } } });
  let done = false, error = null;
  const line = (text) => {
    if (!text.trim()) return;
    const j = JSON.parse(text);
    if (j.done) done = true; else if (j.error) error = j.error; else { parts.push(j); onPart(j); }
  };
  try {
    const res = await fetch('/api/chat/stream', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
    if (!res.ok) return { ok: false, status: res.status, body: await res.json().catch(() => null) };
    const reader = res.body.getReader(), decoder = new TextDecoder();
    for (let rest = ''; ;) {
      const { value, done: end } = await reader.read();
      const lines = (rest + (end ? decoder.decode() : decoder.decode(value, { stream: true }))).split('\n');
      rest = lines.pop();
      lines.forEach(line);
      if (end) { line(rest); break; }
    }
  } catch {
    return failed(signal?.aborted ? 'Stopped.' : parts.length ? 'The answer was cut off.' : OFFLINE);
  }
  return done ? { ok: true, status: 200, body: whole() } : failed(error?.message ?? 'The answer was cut off.', 200);
}
export const sendChat = (body) =>
  call('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
// ---- dating profiles (docs/DATING_PROFILES.md); the key is the profile's own, kept by this browser ----
const keyed = (key, extra = {}) => ({ ...(key ? { 'X-Profile-Key': key } : {}), ...extra });
const json = { 'Content-Type': 'application/json' };
export const getDatingOptions = () => call('/api/dating/options');
export const signUpProfile = (body) => call('/api/dating/profiles', { method: 'POST', headers: json, body: JSON.stringify(body) });
export const getProfile = (id, key) => call(`/api/dating/profiles/${encodeURIComponent(id)}`, { headers: keyed(key), cache: 'no-store' });
export const saveProfile = (id, key, body) =>
  call(`/api/dating/profiles/${encodeURIComponent(id)}`, { method: 'PUT', headers: keyed(key, json), body: JSON.stringify(body) });
const mine = (me, path, method = 'GET', body) =>
  call(`/api/dating/profiles/${encodeURIComponent(me.id)}/${path}`, { method, headers: keyed(me.key, body ? json : {}), cache: 'no-store', ...(body && { body: JSON.stringify(body) }) });
export const getPeople = (me) => mine(me, 'people');
export const choosePerson = (me, id, choice) => mine(me, `choices/${encodeURIComponent(id)}`, 'PUT', { choice });
export const undoPass = (me, id) => mine(me, `choices/${encodeURIComponent(id)}`, 'DELETE');
export const forgetPasses = (me) => mine(me, 'passes', 'DELETE');
export const blockPerson = (me, id) => mine(me, `blocks/${encodeURIComponent(id)}`, 'PUT');
export const unblockPerson = (me, id) => mine(me, `blocks/${encodeURIComponent(id)}`, 'DELETE');
export const reportPerson = (me, id, report) => mine(me, `reports/${encodeURIComponent(id)}`, 'POST', report);
export const getMessages = (me, id, after = 0) => mine(me, `messages/${encodeURIComponent(id)}?after=${after}`);
export const sendMessage = (me, id, text) => mine(me, `messages/${encodeURIComponent(id)}`, 'POST', { text });
export const meetAgain = (me, id, again) => mine(me, `again/${encodeURIComponent(id)}`, 'PUT', { again });
/** Together again: our answer after the last time counts no more. */
export const newEvening = (me, id) => mine(me, `again/${encodeURIComponent(id)}`, 'DELETE');
/** After a date: { seconds, mine, theirs }, for this person's own suggestions. */
export const tellDate = (me, id, date) => mine(me, `dates/${encodeURIComponent(id)}`, 'PUT', date);
/** Video on a date: word 'yes', 'keep' (renews a yes) or 'no'; without one only looks. -> { ready, mine, both } */
export const askVideo = (me, id, word) => mine(me, `video/${encodeURIComponent(id)}`, ...(word ? ['PUT', { say: word }] : []));
/** The face reveal: word 'yes' with how 'photo' | 'camera', 'keep' (renews a yes) or 'no'; without one only looks. -> { mine, both, my_photo, theirs_how only when both } */
export const askReveal = (me, id, word, how) => mine(me, `reveal/${encodeURIComponent(id)}`, ...(word ? ['PUT', { say: word, ...(how && { how }) }] : []));
export const askPhotoStep = (me, id, step) => mine(me, `photos/${encodeURIComponent(id)}`, 'PUT', { step });
/** A picture: { ok, blob } or { ok: false, body }. */
async function pictureOf(me, path, from = 'photos') {
  try {
    const r = await fetch(`/api/dating/profiles/${encodeURIComponent(me.id)}/${from}/${path}`, { headers: keyed(me.key), cache: 'no-store' });
    return r.ok ? { ok: true, blob: await r.blob() } : { ok: false, status: r.status, body: await r.json().catch(() => null) };
  } catch { return { ok: false, status: 0, body: null }; }
}
export const getTheirPhoto = (me, id) => pictureOf(me, encodeURIComponent(id));
export const getPhotoPreview = (me, id, step) => pictureOf(me, `${encodeURIComponent(id)}/preview?step=${step}`);
/** In the face reveal: theirs only while both are ready, ours as they would see it. */
export const getRevealPhoto = (me, id) => pictureOf(me, `${encodeURIComponent(id)}/photo`, 'reveal');
export const getRevealPreview = (me, id) => pictureOf(me, `${encodeURIComponent(id)}/preview`, 'reveal');
export const deleteProfile = (id, key) => call(`/api/dating/profiles/${encodeURIComponent(id)}`, { method: 'DELETE', headers: keyed(key) });
