// The car's radio on the panel (carMusic.js has the rules): one button; the stations open in place, as the colours of the car do. How loud, and "Not for me", are one's own.
import { iconWords } from '../ui/icons.js';
import { BEATS, STATIONS, createCarMusic, notesOf } from './carMusic.js';
import { createPlayer } from './tones.js';

const SAID = 6; // seconds: "Ravi put on Jazz." stays that long
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

/** @param trip the panel; button (words, onPress, class) of the World; them () -> their name; drawn () draws the panel anew; chosen (): a station was pressed */
export function createRadio({ send, first, storage, trip, button, them, drawn, chosen = () => {} }) {
  const music = createCarMusic({ send, first, storage, onChange: () => { if (music.state.by === 'them' && music.state.station !== before) said = SAID; before = music.state.station; drawn(); } }), player = createPlayer({ beats: BEATS, notesOf, volume: 0.45 });
  let open = false, said = 0, before = null;
  const opener = button('', () => { open = !open; if (open && trip.classList.contains('open')) trip.querySelector('.world-ride-more')?.click(); drawn(); }, 'world-music'); opener.setAttribute('aria-expanded', 'false');
  const says = el('p'), choice = el('div', { className: 'world-stations' }, ...[[null, 'Off'], ...Object.entries(STATIONS)].map(([k, name]) => { const b = button(name, () => { music.choose(k); if (k) chosen(); drawn(); }); b.dataset.station = k ?? ''; return b; }));
  choice.setAttribute('role', 'group'); choice.setAttribute('aria-label', 'Music in the car'); says.setAttribute('role', 'status');
  const range = el('input', { type: 'range', min: 0, max: 100, step: 5 }), mute = button('', () => music.mute()), own = el('div', { className: 'world-row world-loud' }, el('label', {}, 'Volume', range), mute);
  range.addEventListener('input', () => music.loud(range.value / 100)); range.addEventListener('change', () => range.blur()); // the arrow keys drive again
  const row = el('div', { className: 'world-radio', hidden: true }, says, choice, own);
  return {
    opener, row, music,
    /** What we would hear: a station, or null when it is off, or off for us. */
    get station() { return music.state.off ? null : music.state.station; },
    /** may: we sit in the car and nobody waits for an answer; quiet: the video on the car's screen has the sound (carScreen.js). */
    draw({ car, may, here, quiet = false }) {
      open &&= car && may && !trip.classList.contains('painting'); const { station, by, off, volume } = music.state, name = station && STATIONS[station], who = them() || 'Someone';
      opener.hidden = !car; opener.setAttribute('aria-expanded', String(open)); trip.classList.toggle('tuning', open); iconWords(opener, open ? 'Done' : '[music] Music'); opener.classList.toggle('on', !!name && !off && !open); opener.title = opener.ariaLabel = open ? 'Done' : name ? `Music: ${name}${off ? ', not for you' : ''}` : 'Music';
      const words = open ? (name ? off ? `Playing, but not for you: ${name}.` : quiet ? `You hear your video. Press ${name} to hear the music.` : by === 'them' ? `${who} put on ${name}.` : `Now playing: ${name}.` : here ? 'Music for the drive: you both hear the same.' : 'Music for the drive.') : said > 0 && by === 'them' && name ? `${who} put on ${name}.` : '';
      row.hidden = !car || !words; if (says.textContent !== words) says.textContent = words; choice.hidden = own.hidden = !open;
      for (const b of choice.children) b.setAttribute('aria-pressed', String((b.dataset.station || null) === station));
      if (document.activeElement !== range) range.value = Math.round(volume * 100); mute.textContent = off ? 'Hear it again' : 'Not for me'; mute.disabled = !station;
    },
    /** Every frame. ride: there is one; car: we sit in it; here: with somebody; quiet: as for draw. The music goes on for the other one, and in time, when we do not hear it. */
    tick(dt, { ride, car, here, talking, recording, quiet = false }) {
      if (ride) music.tick(dt, here); if (said > 0 && (said -= dt) <= 0) drawn(); const [station, loud] = ride ? music.heard({ car, talking, recording }) : [null, 0]; player.tick(quiet ? null : station, music.state.clock, loud);
    },
    take(data) { music.take(data); },
    end() { open = false; said = 0; before = null; player.tick(null); music.end(); },
  };
}
