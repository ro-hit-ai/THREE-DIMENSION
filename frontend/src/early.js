// First of all (main.js imports it before anything else): asks for the files of the body the page always starts with (avatar/maleRig.js, loadMaleBody), so they
// come while the page is still being set up. Not in index.html: there they took the line from the script, and on a phone the buttons came a second later.
export const FIRST = [
  ['/models/male08/male08.glb', 'fetch'], ['/models/male08/head.jpg', 'image'], ['/models/male08/body.jpg', 'image'], ['/models/male08/hair.webp', 'image'],
  ['/models/male08/skin-mask.png', 'image'], ['/models/face-model/face-model.json', 'fetch'], ['/models/face-model/face-model.bin', 'fetch'],
];
if (typeof document !== 'undefined') {
  for (const [href, as] of FIRST) document.head.append(Object.assign(document.createElement('link'), { rel: 'preload', as, crossOrigin: 'anonymous', href })); // crossOrigin: as three.js asks for them, or they would be fetched twice
}
