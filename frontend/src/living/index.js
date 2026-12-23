// The living stage: touch a part of the avatar to change it, a film camera, and light that follows the mood. This file joins the parts to
// the page; main.js calls update() once for every picture. docs/LIVING_STAGE.md.
import './living.css';
import { hairPicture, wearPicture } from '../ui/pictures.js';
import { DANCES, createFilmCamera, sceneOf } from './camera.js';
import { choicesOf } from './choices.js';
import { createFan } from './fan.js';
import { PART_NAMES } from './parts.js';
import { createReveal } from './reveal.js';
import { createTouch } from './touch.js';

const SEEN = 'studioTouched', FILM = 'studioFilmCamera';
const kept = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key, v) => { try { localStorage.setItem(key, v); } catch { /* a private window: not kept */ } };

/**
 * @param from getAvatar(), editor (specEditor.js), dressing (dressUp.js), speaking(), writing(), busy(): something else owns the stage
 * @param light { setMood(name), update(dt) } or null (light.js); opener { openAt(part), canOpen(part) } (ui/open.js); reducedMotion()
 */
export function initLiving({ stage, container, getAvatar, editor, dressing, speaking, writing, busy, turning, light = null, opener, reducedMotion = () => false }) {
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
  if (!kept(SEEN)) { hint = Object.assign(document.createElement('p'), { id: 'living-hint', textContent: 'Touch the hair, the face or the clothes to change them' }); layer.append(hint); }

  const touch = createTouch({
    canvas: stage.renderer.domElement, camera: stage.camera, getAvatar, label, reducedMotion, allowed: () => !busy() && !reveal.scene && getAvatar().object3d.parent !== null,
    onPick: pick, onDrag: () => film.release(), onAway: () => fan.close(),
  });
  const fan = createFan({ root: fanRoot, camera: stage.camera, reducedMotion, onClose: () => touch.hold(null), onAll(part) { fan.close(); opener.openAt(part); } });

  const reveal = createReveal({ stage, root: layer, getAvatar, reducedMotion, allowed: () => !busy(), onStart: () => fan.close() });

  function pick(part) {
    const avatar = getAvatar();
    if (part === fan.part) { fan.close(); return; }
    const groups = choicesOf(part, {
      kind: avatar.kind, canWear: avatar.canWear, hairStyles: editor.hairStyles(), spec: () => editor.getSpec(), look: () => dressing.getLook(), hairImage: (s) => hairPicture(s, avatar.kind), wearImage: (what, v) => wearPicture(what, v, avatar.kind),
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
    film, touch, fan, reveal,
    /** The person pressed a view button: that view stays. */
    viewChosen() { film.release(); },
    /** Another body is on the stage. */
    avatarChanged() { fan.close(); touch.forget(); },
    /** After the avatar has moved, before the picture is drawn. */
    update(dt) {
      const avatar = getAvatar(), gesture = avatar.gesture ?? null, scale = avatar.viewScale ?? 1;
      if (busy() && fan.part) fan.close();
      film.update(dt, sceneOf({ part: reveal.scene ?? fan.part, section: dressing.section, gesture, speaking: speaking(), writing: writing() }), { scale });
      stage.camera.lookAt(stage.controls.target); stage.camera.updateMatrixWorld(); // the choices stand where the picture will show the part
      reveal.update(dt); touch.update(dt); fan.update(dt, scale);
      light?.setMood(DANCES.has(gesture) ? 'stage' : writing() ? 'thinking' : avatar.mood ?? null); light?.update(dt);
    },
  };
}
