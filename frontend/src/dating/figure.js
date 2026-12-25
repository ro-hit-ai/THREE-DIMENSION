// The avatar on a dating card: a picture that comes alive for a moment, to wave or to say its hello (portrait.js draws it, intro.js speaks).
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }

/**
 * @param portraits portrait.js; name: whose avatar, for screen readers; look, hue: how it looks
 * @param letter shown until the picture is there, and when there is none
 * @param press whether pressing it makes it wave
 */
export function createFigure({ portraits, look, hue, name, letter = '', press = true }) {
  const img = el('img', { alt: press ? '' : name }), box = press ? el('button', { type: 'button', className: 'dating-figure', title: 'Press to see them wave' }, img, el('span', { textContent: '\u{1F44B}' })) : el('div', { className: 'dating-figure' }, img);
  if (press) box.setAttribute('aria-label', `${name}. Press to see it wave.`);
  box.style.setProperty('--hue', String(hue)); if (letter) box.prepend(el('b', { textContent: letter, ariaHidden: 'true' })); // there at once, until the avatar is drawn over it
  let canvas = null, turn = 0, now = null;

  const api = {
    box,
    /** Another look; resolves when it is drawn. false: there is nothing to show. */
    async set(next) {
      now = next; turn++;
      try {
        const src = await portraits.picture(next, hue);
        if (now !== next) return true;
        if (src) { img.src = src; return true; }
      } catch (e) { console.warn('dating: avatar picture', e); }
      if (now === next) { if (letter) img.hidden = true; else box.hidden = true; }
      return false;
    },
    /** Comes alive for one job (portrait.js live). A newer job ends the one before. Resolves when it is over. */
    async live(job) {
      const mine = ++turn;
      if (!canvas) {
        canvas = el('canvas', { width: 960, height: 600 });
        if (img.complete && img.naturalWidth) canvas.getContext('2d').drawImage(img, 0, 0, 960, 600);
        img.replaceWith(canvas);
      }
      try {
        await portraits.live(now, hue, canvas, { ...job, start: (a) => turn === mine && job.start?.(a) !== false, step: (dt, a) => turn === mine && job.step(dt, a) });
      } catch (e) { console.warn('dating: avatar', e); } finally {
        if (turn === mine || !box.isConnected) { canvas?.replaceWith(img); canvas = null; }
      }
    },
    wave() {
      let left = 3.2;
      return api.live({ start(a) { a.play('wave')?.catch?.(() => {}); }, step: (dt) => (left -= dt) > 0 });
    },
  };
  if (press) { let waving = false; box.addEventListener('click', async () => { if (waving || !img.src) return; waving = true; try { await api.wave(); } finally { waving = false; } }); }
  if (look) api.set(look);
  return api;
}
