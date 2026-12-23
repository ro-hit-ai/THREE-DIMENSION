// The two avatars of a conversation on the stage: puts them in their places, turns their heads to each other every frame, and moves the
// speaker's lips (the frame from player.js). Talks to the avatars only through their interface (avatar/index.js).
import { attention, lookAngles, nodAt, nodTimes, placeFor } from './pair.js';
import { pickBeatGesture } from '../speech/sync.js';

const WHO = ['male', 'female'];
const otherOf = (who) => (who === 'male' ? 'female' : 'male');

/** Where the eyes are: above the avatar's place, at eye height (1.686 m for the man at standard height; viewScale scales it, so hers is lower). The joints of the
 * realistic bodies are not in the scene, so their world positions cannot be asked. */
export const EYE_HEIGHT = 1.686;
const headOf = (a) => [a.object3d.position.x, EYE_HEIGHT * a.viewScale, a.object3d.position.z];

export function createPairScene() {
  let cast = null, beatCount = 0, nods = [], lastT = Infinity;

  return {
    get cast() { return cast; },
    /** cast: { male, female } avatars, both already on the stage. */
    place(next) {
      cast = next; beatCount = 0; nods = []; lastT = Infinity;
      for (const who of WHO) {
        const p = placeFor(who), o = cast[who].object3d;
        o.position.x = p.x; o.position.z = p.z; o.rotation.y = p.yaw;
        o.updateMatrixWorld(true);
      }
    },
    /** Back to one avatar in the middle, looking ahead with the mouth shut. */
    release() {
      if (!cast) return;
      for (const who of WHO) {
        const a = cast[who];
        a.object3d.position.x = a.object3d.position.z = 0; a.object3d.rotation.y = 0;
        a.setLookAt?.(null); a.setMouth({ open: 0 }); a.setSpeaking(false);
      }
      cast = null;
    },
    /**
     * Call every frame BEFORE the avatars' update.
     * @param said player.tick(dt): who speaks now and the mouth, or null between lines
     * @param who player.who: who has the word (also between lines)
     */
    update(said, who) {
      if (!cast) return;
      if (said) {
        if (said.t < lastT) nods = nodTimes(said.duration, said.beats); // a new line
        lastT = said.t;
      }
      for (const me of WHO) {
        const a = cast[me], role = me === who ? 'speaker' : 'listener';
        const look = attention(lookAngles(headOf(a), a.object3d.rotation.y, headOf(cast[otherOf(me)])), role);
        if (role === 'listener' && said) look.pitch += nods.reduce((sum, at) => sum + nodAt(said.t, at), 0);
        a.setLookAt?.(look);
        if (said?.who === me) {
          a.setMouth(said.frame); a.setSpeaking(said.frame.active);
          for (const b of said.frame.beats) { const g = pickBeatGesture(b, beatCount++); a.play(g.name, { strength: g.strength, quiet: true }); }
        } else { a.setMouth({ open: 0 }); a.setSpeaking(false); }
      }
    },
  };
}
