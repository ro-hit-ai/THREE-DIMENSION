// The face reveal on the screen (docs/DATING_REVEAL.md): a row for the panel, and the two faces over the stage. reveal.js knows the rules.
//   const reveal = createRevealView({ me: () => ({ id, key }), other: { id, name, demo }, rooms, stage, avatars: () => ({ me, them }), calm: () => bool, onChange })
//   panel.append(reveal.row); overTheStage.append(reveal.faces);   // faces fills the box it is put in, which has a position
//   reveal.tick(dt)            every frame;  reveal.cover(right, bottom)  what the panel hides of the stage, in px;  reveal.end()  on leaving, Block and Report: the camera is off at once
import { askReveal, getRevealPhoto, getRevealPreview } from '../api.js';
import { iconWords } from '../ui/icons.js';
import { createReveal, fade, oursLeft, soft } from './reveal.js';
import { openCamera } from './video.js';
import './reveal.css';

const LATE = 8; // seconds until it is said that a picture is not here yet
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }
const button = (text, act, className = '') => { const b = iconWords(el('button', { type: 'button', className }), text); b.addEventListener('click', act); return b; };

export function createRevealView({ me, other, rooms, stage, avatars, calm = () => false, onChange = () => {}, api = { askReveal, getRevealPhoto, getRevealPreview }, camera = openCamera }) {
  const { name } = other, row = el('div', { className: 'dating-reveal' }), faces = el('div', { className: 'reveal-faces', hidden: true }), urls = new Set();
  const face = (cls, label) => { const img = el('img', { alt: label, hidden: true }), video = el('video', { autoplay: true, playsInline: true, muted: true, disablePictureInPicture: true, hidden: true }); video.setAttribute('aria-label', label); return { box: el('div', { className: `reveal-face ${cls}` }, img, video, el('span', { textContent: label })), img, video }; };
  const own = face('own', 'You'), theirs = face('theirs', name), mirror = el('video', { autoplay: true, playsInline: true, muted: true, disablePictureInPicture: true, className: 'reveal-preview camera' }), mine = el('img', { className: 'reveal-preview', alt: 'Your photo, as they would see it' });
  mirror.setAttribute('aria-label', 'Your camera, only you see this'); faces.append(own.box, theirs.box);
  let drawn = '', k = 0, ownPhoto = null, theirPhoto = null, getting = 0, again = 0, waited = 0, to = null, last = 'none', ended = false;

  const peer = () => rooms.view?.peer ?? null, two = () => !!peer() && rooms.view.peers.length === 1;
  const reveal = createReveal({ camera, together: two, direct: () => two() && rooms.view.link === 'direct', onChange: draw,
    async ask(word, how) { const who = me(); if (!who) return { no: 'Your profile in Friends is not here any more.' }; const r = await api.askReveal(who, other.id, word, how); return r.ok ? r.body : r.status ? { no: r.body?.error?.message ?? 'This is not possible now.' } : null; },
    send(track) { if (track) to = peer(); const went = !!to && rooms.video(to, track); if (!track) to = null; return went; } });

  const url = (blob) => { const u = URL.createObjectURL(blob); urls.add(u); return u; };
  const drop = (u) => { if (u) { URL.revokeObjectURL(u); urls.delete(u); } return null; };
  const play = (v, stream) => { if (v.srcObject !== stream) v.srcObject = stream; if (stream && v.isConnected && v.paused) v.play?.().catch(() => {}); };
  function show(f, how, src, stream) { f.img.hidden = how !== 'photo' || !src; f.video.hidden = how !== 'camera'; if (src && f.img.src !== src) f.img.src = src; if (!src) f.img.removeAttribute('src'); play(f.video, how === 'camera' ? stream : null); }
  const there = (f) => (!f.img.hidden && f.img.complete && f.img.naturalWidth > 0) || (!f.video.hidden && f.video.readyState >= 2 && f.video.videoWidth > 2);

  /** The photos that are needed now, ours and theirs. What comes after the end is thrown away. */
  async function fetchPhotos() {
    const now = ++getting, stillOurs = () => now === getting && !ended;
    if (reveal.how === 'photo' && !ownPhoto) { const r = await api.getRevealPreview(me(), other.id); if (!stillOurs()) return; if (!r.ok) { reveal.stop('Your photo could not be opened. You can still use your camera.'); return; } ownPhoto = url(r.blob); mine.src = ownPhoto; }
    if (reveal.theirs === 'photo' && !theirPhoto) { const r = await api.getRevealPhoto(me(), other.id); if (!stillOurs() || reveal.theirs !== 'photo') return; if (r.ok) theirPhoto = url(r.blob); else again = 1.5; }
    draw();
  }
  function draw() {
    if (ended) return; const { state, why, busy, how, hasPhoto } = reveal;
    play(mirror, state !== 'none' && how === 'camera' ? reveal.stream : null);
    if (state !== 'both' && k === 0) theirPhoto = drop(theirPhoto); // not kept a moment longer than it shows
    const key = [state, why, busy, how, hasPhoto, ownPhoto, reveal.theirs, theirPhoto, waited > LATE].join('|'); if (key === drawn) return; drawn = key;
    if ((how === 'photo' && !ownPhoto) || (reveal.theirs === 'photo' && !theirPhoto && !again)) fetchPhotos();
    if (state === 'both') { show(own, how, ownPhoto, reveal.stream); show(theirs, reveal.theirs, theirPhoto, reveal.theirs === 'camera' ? rooms.videoOf(peer()) : null); }
    row.dataset.state = state; const line = (t) => { const p = el('p', { className: 'hint', textContent: t, hidden: !t }); p.setAttribute('role', 'status'); return p; };
    const kept = row.contains(document.activeElement); // the button that had the focus is gone: the next one gets it
    if (other.demo) row.replaceChildren(line(`${name} is a demo person, so there is no real face to show.`));
    else if (state === 'none') row.replaceChildren(button(busy ? 'One moment…' : '[smile] I’m ready to show my face', () => reveal.open()), line(why));
    else if (state === 'choosing' && !how) row.replaceChildren(line(why || `Only if you like. ${name} is not told. How would you show yourself?`), el('div', { className: 'reveal-row' }, hasPhoto && button('[picture] My photo', () => reveal.pick('photo')), button(busy ? 'Opening…' : '[video] My camera', () => reveal.pick('camera'))), button('Not now', () => reveal.stop()));
    else if (state === 'choosing') row.replaceChildren(how === 'camera' ? mirror : mine, line(`Only you see this. ${name} sees it only if they are ready too.`), el('div', { className: 'reveal-row' }, button('Not now', () => reveal.stop()), button('I’m ready', () => reveal.yes(), 'primary')), button(how === 'camera' && !hasPhoto ? 'Back' : 'Choose another way', () => reveal.pick(null)));
    else if (state === 'mine') row.replaceChildren(how === 'camera' ? mirror : mine, line(`You are ready. ${name} finds out only by being ready too. No hurry.`), button('Not now', () => reveal.stop()));
    else row.replaceChildren(line(waited > LATE ? `${name}’s picture is not here yet. One moment…` : `Hello, ${name}. You see each other now.`), button('Back to our avatars', () => reveal.stop('You are both avatars again.')));
    if (kept) (row.querySelector('button.primary') ?? row.querySelector('button'))?.focus({ preventScroll: true });
    if (how === 'camera' && state !== 'both') play(mirror, reveal.stream); // moved in the page: it stands still otherwise
    if (state !== last) { last = state; onChange(state); }
  }
  /** Where somebody's avatar stands across the picture, -1..1. */
  function across(a) { const o = a?.object3d; if (!o || !stage?.camera) return null; const p = o.getWorldPosition(o.position.clone()).project(stage.camera); return Number.isFinite(p.x) ? p.x : null; }
  const leaving = () => api_.end();
  const api_ = {
    row, faces,
    get state() { return other.demo ? 'none' : reveal.state; },
    /** What the panel hides of the stage, in px: the faces keep to the rest. */
    cover(right, bottom) { faces.style.setProperty('--reveal-right', `${right}px`); faces.style.setProperty('--reveal-bottom', `${bottom}px`); },
    tick(dt) {
      if (ended) return; reveal.check(); const both = reveal.state === 'both', was = k;
      if (both) {
        if (reveal.theirs === 'camera') show(theirs, 'camera', null, rooms.videoOf(peer()));
        const ready = there(own) && there(theirs); if (k === 0 && ready) { const a = avatars(); faces.classList.toggle('swap', !oursLeft(across(a.me), across(a.them))); }
        waited = ready ? 0 : waited + dt; if (again > 0 && (again -= dt) <= 0) { again = 0; fetchPhotos(); }
        k = fade(k, dt, { both, ready: ready || k > 0, calm: calm() });
      } else { waited = again = 0; k = fade(k, dt, { both, calm: calm() }); }
      if (k !== was) { faces.style.opacity = String(soft(k)); faces.hidden = k === 0; }
      if (!both && k === 0 && (was > 0 || own.video.srcObject || theirs.video.srcObject)) { for (const f of [own, theirs]) show(f, null, null, null); theirPhoto = drop(theirPhoto); }
      if ((waited > LATE) !== drawn.endsWith('true')) draw();
    },
    /** All of it is over: the camera is off, both are avatars again, and nothing of a face stays. */
    end() { if (ended) return; reveal.stop(); ended = true; getting++; k = 0; faces.hidden = true; faces.style.opacity = '0'; for (const f of [own, theirs]) show(f, null, null, null); play(mirror, null); for (const u of [...urls]) drop(u); mine.removeAttribute('src'); row.replaceChildren(); removeEventListener('pagehide', leaving); row.remove(); faces.remove(); },
  };
  addEventListener('pagehide', leaving); faces.style.opacity = '0'; draw();
  return api_;
}
