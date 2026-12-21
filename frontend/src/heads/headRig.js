// A rig for avatar/index.js whose head is a photo-real splat head (.gshead), so the same gestures, idle movement, talking head
// movement, blinks and gaze drive it. The body is the mannequin's joint tree with its meshes hidden: only the head is drawn, on
// the neck, at standing height. Shapes (mouth, lids, eyes) come from setExpression; the head turns with the 'neck' and 'head' joints.
import { buildRig } from '../avatar/rig.js';
import { createSplatHead } from './splats.js';
import { expressionWeights } from './expression.js';

export function buildSplatHeadRig(head) {
  const rig = buildRig();
  rig.root.traverse((o) => { if (o.isMesh) o.visible = false; }); // keep the joints, drop the stand-in's body
  const splat = createSplatHead(head);
  rig.joints.head.add(splat.object3d); // the head file's pivot (its neck joint) sits on the head joint
  const angles = head.header.angles ?? {};
  return {
    ...rig,
    kind: 'head3d',
    splat,
    /** Called by avatar.update every frame with blink, gaze, mouth opening and shape. */
    setExpression(e) { splat.setWeights(expressionWeights(e, angles)); },
    dispose() { splat.dispose(); },
  };
}
