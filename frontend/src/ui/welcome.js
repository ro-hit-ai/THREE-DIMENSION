// The first visit: three steps, each opening the panel it is about. Shown once (kept in this browser), and again with "?" in the top bar.
const KEY = 'studioWelcomed';
const STEPS = [
  ['spec-panel', 'Choose a character', 'Pick a man, a woman or a cartoon figure. Then choose the hair and the skin.'],
  ['dress-panel', 'Dress it up', 'Try a ready-made look, or choose clothes, extras and a backdrop yourself.'],
  ['speech-panel', 'Make it talk', 'Type a sentence and press the round button. The other tabs have an AI chat, a duet and live rooms.'],
];

/** show(id): opens a panel; first: whether a first visit shows the steps. Returns whether the steps are shown now. */
export function initWelcome({ show, opener, storage = window.localStorage, first = true }) {
  const box = document.createElement('section');
  box.id = 'welcome'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'welcome-title');
  box.innerHTML = `<p id="welcome-step"></p><h2 id="welcome-title" tabindex="-1"></h2><p id="welcome-text"></p>
    <div class="row"><button id="welcome-skip" type="button">Skip</button><span class="dots" aria-hidden="true">${'<i></i>'.repeat(STEPS.length)}</span><button id="welcome-next" class="primary" type="button"></button></div>`;
  document.body.append(box);
  const $ = (id) => box.querySelector(`#welcome-${id}`);
  let at = 0;
  function step(n) {
    at = n;
    const [panel, title, text] = STEPS[n];
    show(panel);
    $('step').textContent = `Step ${n + 1} of ${STEPS.length}`; $('title').textContent = title; $('text').textContent = text;
    $('next').textContent = n === STEPS.length - 1 ? 'Start' : 'Next';
    box.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i <= n));
  }
  function close() { box.hidden = true; try { storage.setItem(KEY, 'yes'); } catch { /* not kept: shown again next time */ } }
  const open = () => { box.hidden = false; step(0); };
  $('skip').addEventListener('click', () => { close(); opener.focus(); });
  $('next').addEventListener('click', () => { if (at < STEPS.length - 1) step(at + 1); else close(); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); opener.focus(); } });
  opener.addEventListener('click', () => { open(); $('title').focus(); });
  let seen = null;
  try { seen = storage.getItem(KEY); } catch { /* */ }
  if (!seen && first) open();
  return !seen && first;
}
