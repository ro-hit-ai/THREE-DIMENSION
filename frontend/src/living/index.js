// The living stage: touch a part of the avatar to change it, a film camera, and light that follows the mood. This file joins the parts to
// the page; main.js calls update() once for every picture. docs/LIVING_STAGE.md.
import './living.css';
import { facePicture, hairPicture, wearPicture } from '../ui/pictures.js';
import { createAsk } from './ask.js';
import { DANCES, createFilmCamera, sceneOf } from './camera.js';
import { choicesOf } from './choices.js';
import { createFan } from './fan.js';
import { DEFAULT_LOOK } from '../avatar/wardrobe.js';
import { PART_NAMES } from './parts.js';
import { createHistory } from './history.js';
import { createReveal } from './reveal.js';
import { createTouch } from './touch.js';

const SEEN = 'studioTouched', FILM = 'studioFilmCamera';
const kept = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key, v) => { try { localStorage.setItem(key, v); } catch { /* a private window: not kept */ } };

/**
 * @param from getAvatar(), editor (specEditor.js), dressing (dressUp.js), speaking(), writing(), busy(): something else owns the stage
 * @param tools for what the person tells it (ask.js): { kind(): the body asked for, showKind(kind), stop(), speak(text), hush(), toChat(text), view('face' | 'body'), turn(on), draw('realistic' | 'stylized'), hairStyles } or null
 * @param light { setMood(name), update(dt) } or null (light.js); opener { openAt(part), canOpen(part) } (ui/open.js); reducedMotion()
 */
export function initLiving({ stage, container, getAvatar, editor, dressing, speaking, writing, busy, turning, section = () => dressing.section, light = null, opener, reducedMotion = () => false, tools = null }) {
  const layer = Object.assign(document.createElement('div'), { id: 'living' });
  layer.innerHTML = '<div id="living-name" aria-hidden="true"><span></span> <i>· click to change</i></div><div id="living-fan" role="dialog"></div>';
  container.append(layer);
  const [label, fanRoot] = layer.children;

  const film = createFilmCamera(stage, { allowed: () => !busy() && !turning() && !reducedMotion(), enabled: kept(FILM) !== 'off' });
  const button = Object.assign(document.createElement('button'), { id: 'film-camera', type: 'button' });
  const showButton = () => { button.setAttribute('aria-pressed', String(film.on)); button.textContent = `Film camera: ${film.on ? 'on' : 'off'}`; button.title = `Film camera ${film.on ? 'on' : 'off'}: it moves to the face, the clothes or the dance by itself`; };
  button.addEventListener('click', () => { film.setOn(!film.on); keep(FILM, film.on ? 'on' : 'off'); showButton(); });
  showButton();
  document.getElementById('view-tools').append(button);

  let hint = null;
  if (!kept(SEEN)) { hint = Object.assign(document.createElement('p'), { id: 'living-hint', textContent: 'Touch the hair, face or clothes to change them' }); layer.append(hint); }

  const touch = createTouch({
    canvas: stage.renderer.domElement, camera: stage.camera, getAvatar, label, reducedMotion, allowed: () => !busy() && !reveal.scene && getAvatar().object3d.parent !== null,
    onPick: pick, onDrag: () => film.release(), onAway: () => fan.close(),
  });
  const fan = createFan({ root: fanRoot, camera: stage.camera, reducedMotion, onClose: () => touch.hold(null), onAll(part) { fan.close(); opener.openAt(part); } });

  const reveal = createReveal({ stage, root: layer, getAvatar, reducedMotion, allowed: () => !busy(), onStart: () => fan.close() });

  const state = () => { const a = getAvatar(); return { kind: a.kind, canWear: a.canWear, hairStyles: editor.hairStyles(), spec: editor.getSpec(), look: dressing.getLook() }; };
  // ---- tell it what to change, and undo ----
  let ask = null, history = null, shows = null, showsFor = 0, turn = 0; // turn: which row of moves is playing
  if (tools) {
    history = createHistory({
      read() { const a = getAvatar(), kind = tools.kind(); return a.kind === kind && a.object3d.parent && !reveal.scene && !busy() ? { kind, spec: editor.getSpec(), look: dressing.getLook() } : null; },
      async write(s) { fan.close(); if (tools.kind() !== s.kind) await tools.showKind(s.kind); editor.change(s.spec); dressing.change(s.look); },
      onChange: () => ask?.steps(),
    });
    ask = createAsk({
      root: layer, history, hush: tools.hush, toChat: tools.toChat, allowed: () => !busy() && !fan.part && !reveal.scene,
      now: state,
      act,
    });
  }
  /** Does what understand() found; resolves to what was done, in words. */
  async function act(r) {
    if (hint) { hint.remove(); hint = null; keep(SEEN, 'yes'); }
    let words = r.words;
    if (r.kind && r.kind !== getAvatar().kind) await tools.showKind(r.kind);
    const styles = editor.hairStyles().map(([v]) => v);
    if (r.spec.hair_style && !styles.includes(r.spec.hair_style)) { delete r.spec.hair_style; words = words.filter((w) => !/hair|bald|afro|mohawk|bob|quiff|tail|knot/i.test(w)); words.push('Not this hairstyle on this body'); }
    if (Object.keys(r.spec).length) editor.change(r.spec);
    if (Object.keys(r.look).length && getAvatar().canWear) dressing.change(r.look); else if ('backdrop' in r.look) dressing.change({ backdrop: r.look.backdrop });
    dressing.refresh();
    if (r.mood !== undefined) tools.mood(r.mood);
    for (const c of r.commands) {
      if (c === 'undo' || c === 'redo') { if (!(await history[c]())) return [`Nothing to ${c}`]; }
      else if (c === 'surprise') dressing.surprise(); else if (c === 'confetti') dressing.confetti(); else if (c === 'photo') dressing.snapshot(); else if (c === 'card') { const no = tools.card(); if (no) return [no]; } else if (c === 'reset') dressing.change(DEFAULT_LOOK);
      else if (c === 'face' || c === 'body') { film.release(); tools.view(c); } else if (c === 'turn' || c === 'still') tools.turn(c === 'turn'); else if (c === 'stylized' || c === 'realistic') tools.draw(c); else if (c === 'stop') { turn++; tools.stop(); }
    }
    const parts = [...r.parts]; // the camera shows what changed, when that is one place
    if (parts.length && !r.plays.length && !r.commands.length) { shows = parts.length === 1 && parts[0] !== 'all' ? parts[0] : 'outfit'; showsFor = 3; }
    if (r.plays.length) (async () => { const a = getAvatar(), mine = ++turn; for (const name of r.plays) { if (getAvatar() !== a || turn !== mine) return; await a.play(name); } })();
    if (r.say) tools.speak(r.say);
    return words;
  }

  function pick(part) {
    const avatar = getAvatar();
    if (part === fan.part) { fan.close(); return; }
    const groups = choicesOf(part, {
      kind: avatar.kind, canWear: avatar.canWear, hairStyles: editor.hairChoices(), faces: editor.faceChoices(), faceImage: (id) => facePicture(id, avatar.kind), spec: () => editor.getSpec(), look: () => dressing.getLook(), hairImage: (s) => hairPicture(s, avatar.kind), wearImage: (what, v) => wearPicture(what, v, avatar.kind),
    }, {
      spec(patch) { editor.change(patch); if ('hair_style' in patch) getAvatar().wear(dressing.getLook()); dressing.refresh(); }, // a hat sits on the new hair
      look(patch) { dressing.change(patch); },
    });
    if (!groups.length) return;
    if (hint) { hint.remove(); hint = null; keep(SEEN, 'yes'); }
    fan.show(part, part === 'bottom' && dressing.getLook().bottom !== 'trousers' ? 'Skirt' : PART_NAMES[part], groups, { all: opener.canOpen(part) });
    touch.hold(part);
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (fan.part || reveal.scene) && !e.defaultPrevented) { e.preventDefault(); reveal.end(); fan.close(); } }, true);

  return {
    film, touch, fan, reveal, ask, history, state, act,
    /** The person pressed a view button: that view stays. */
    viewChosen() { film.release(); },
    /** Another body is on the stage. */
    avatarChanged() { fan.close(); touch.forget(); },
    /** After the avatar has moved, before the picture is drawn. */
    update(dt) {
      const avatar = getAvatar(), gesture = avatar.gesture ?? null, scale = avatar.viewScale ?? 1;
      if (busy() && fan.part) fan.close();
      film.update(dt, sceneOf({ part: reveal.scene ?? fan.part ?? (showsFor > 0 ? shows : null), section: section(), gesture, speaking: speaking(), writing: writing() }), { scale });
      stage.camera.lookAt(stage.controls.target); stage.camera.updateMatrixWorld(); // the choices stand where the picture will show the part
      showsFor -= dt; history?.update(dt); ask?.update(dt); reveal.update(dt); touch.update(dt); fan.update(dt, scale);
      light?.setMood(DANCES.has(gesture) ? 'stage' : writing() ? 'thinking' : avatar.mood ?? null); light?.update(dt);
    },
  };
}
