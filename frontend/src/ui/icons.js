// The line icons for buttons and lists: one stroke, the colour of the words beside them (as in the main menu). One sign, one meaning: globe the World, friends Friends, chat talk, map places, compass on the way to somebody, smile company. Emoji are for what people send each other.
const PATHS = {
  globe: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c2.6 2.3 3.8 5.2 3.8 8.5s-1.2 6.2-3.8 8.5c-2.6-2.3-3.8-5.2-3.8-8.5s1.2-6.2 3.8-8.5Z',
  friends: 'M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20c0-3.7 2.9-6 6.5-6s6.5 2.3 6.5 6M15.5 5.3a3.5 3.5 0 0 1 0 6.4M18 14.6c2.1.8 3.5 2.7 3.5 5.4',
  chat: 'M20 4H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h3v4l5-4h8a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1ZM8 10.5h.01M12 10.5h.01M16 10.5h.01',
  present: 'M3 4h18M4.5 4v11h15V4M12 15v3M8 21l4-3 4 3M8.5 11.5l2.5-3 2 2 2.5-3',
  story: 'M12 6.5C10 4.9 7 4.4 3.5 4.5v13.6c3.5-.1 6.5.4 8.5 2 2-1.6 5-2.1 8.5-2V4.5C17 4.4 14 4.9 12 6.5zM12 6.5v13.6',
  orbit: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5v7M9 12l3 3 3-3',
  lamp: 'M8.5 4h7l3 8.5h-13zM12 12.5V20M8.5 20h7',
  hanger: 'M12 9V7.4a2 2 0 1 0-2-2M12 9l8.4 6.2c1.1.8.5 2.6-.9 2.6h-15c-1.4 0-2-1.8-.9-2.6z',
  scissors: 'M6 3.8a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8zM6 15.4a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8zM8 7.6 20 18M8 16.4 20 6',
  shirt: 'M8.6 4 4 6.4 5.4 11l2.1-.7V20h9v-9.7l2.1.7L20 6.4 15.4 4a3.5 3.5 0 0 1-6.8 0z',
  glasses: 'M3 14a3.4 3.4 0 1 0 6.8 0A3.4 3.4 0 0 0 3 14zM14.2 14a3.4 3.4 0 1 0 6.8 0 3.4 3.4 0 0 0-6.8 0zM9.8 13.6c1.2-1 3.2-1 4.4 0M3.1 13 5 7.5M20.9 13 19 7.5',
  gem: 'M7 4.5h10l4 5L12 20 3 9.5zM3 9.5h18M9 9.5l3 10.5 3-10.5-3-5z',
  picture: 'M4 5h16v14H4zM4 16l4.5-4.5 4 4L15 13l5 4.5M15.6 9h.01',
  shuffle: 'M4 7h3c4.5 0 5 10 9.5 10H20M4 17h3c1.7 0 2.8-1.5 3.7-3.3M13 10.2C13.9 8.5 14.9 7 16.5 7H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5',
  bookmark: 'M7 4h10v16l-5-3.6L7 20z',
  map: 'M3.5 6.5 9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5L3.5 20zM9 4v13.5M15 6.5V20',
  compass: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM15.5 8.5l-2 5-5 2 2-5z',
  people: 'M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3.5 19c0-3.3 2.2-5 5.5-5s5.5 1.7 5.5 5M15.5 5.3a3 3 0 0 1 0 5.5M17 14.3c2.2.5 3.5 2.1 3.5 4.7',
  walk: 'M13 3.5a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM12.5 9.5 10.5 14l3.5 2.5 1 4M10.5 14 9 17.5 6.5 20M12.5 9.5 9.5 10.5 8 13M12.5 9.5l2 2.5 3 .8',
  meet: 'M7 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM17 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM2.8 19c0-3 1.7-4.7 4.2-4.7 1.8 0 3 .7 3.7 2M21.2 19c0-3-1.7-4.7-4.2-4.7-1.8 0-3 .7-3.7 2',
  sofa: 'M6 11V8.5A2.5 2.5 0 0 1 8.5 6h7A2.5 2.5 0 0 1 18 8.5V11M3.5 12.5a1.8 1.8 0 0 1 3.5 0V14h10v-1.5a1.8 1.8 0 0 1 3.5 0V18h-17zM6 18v2M18 18v2',
  message: 'M4 5.5h16v11h-9L7 20v-3.5H4z',
  wave: 'M8 13V6.5a1.3 1.3 0 0 1 2.6 0V11M10.6 11V5a1.3 1.3 0 0 1 2.6 0v6M13.2 11V6.3a1.3 1.3 0 0 1 2.6 0V13l1.3-1.7c1-1.3 2.7-.2 2 1.2-1.4 3-2.7 7.5-7.1 7.5C9 20 7 18 6 15.5l-1.3-3.2c-.6-1.5 1.3-2.3 2.1-1L8 13',
  paw: 'M12 12.5c-2.5 0-5 2.5-5 4.8 0 1.5 1.2 2.2 2.5 2.2 1 0 1.5-.5 2.5-.5s1.5.5 2.5.5c1.3 0 2.5-.7 2.5-2.2 0-2.3-2.5-4.8-5-4.8zM5.5 9.5v1.5M9.5 5.5V8M14.5 5.5V8M18.5 9.5v1.5',
  shadow: 'M8.5 8.2a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4zM4 20v-5.5a4.5 4.5 0 0 1 9 0V20M15.5 5.5a2.7 2.7 0 0 1 0 5M16.5 13.5a4.5 4.5 0 0 1 3.5 4.4V20',
  portal: 'M12 2.8c3.6 0 6.5 4.1 6.5 9.2s-2.9 9.2-6.5 9.2-6.5-4.1-6.5-9.2 2.9-9.2 6.5-9.2zM12 7.2c1.7 0 3 2.1 3 4.8s-1.3 4.8-3 4.8-3-2.1-3-4.8 1.3-4.8 3-4.8z',
  wand: 'M4 20 15 9M15 9l1.5-1.5M17.5 2.5v3M16 4h3M20.5 7.5v2M19.5 8.5h2M12 3.5v2M11 4.5h2',
  hat: 'M8.5 13V7.5c0-1.5 1.6-2.5 3.5-2.5s3.5 1 3.5 2.5V13M3 13.5c2 2.2 5.2 3.3 9 3.3s7-1.1 9-3.3c-2.6.6-5.6.9-9 .9s-6.4-.3-9-.9z',
  jar: 'M8 3h8v3H8zM7 6h10c1.6 1.3 2.5 2.8 2.5 5v7a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3v-7c0-2.2.9-3.7 2.5-5zM12 11.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  whisper: 'M4 9.5c2.5-2.4 5-2.4 7.5 0s5 2.4 8.5 0M4 14c2.5-2.4 5-2.4 7.5 0s3.5 2.2 5.5 1M6.5 5.2v.01M17.5 5v.01M20 18.5v.01',
  mic: 'M12 3.5a2.8 2.8 0 0 0-2.8 2.8v5a2.8 2.8 0 0 0 5.6 0v-5A2.8 2.8 0 0 0 12 3.5zM6 11a6 6 0 0 0 12 0M12 17v3.5',
  mute: 'M9.2 9v2.3a2.8 2.8 0 0 0 4.6 2.1M14.8 10V6.3a2.8 2.8 0 0 0-5.3-1.2M6 11a6 6 0 0 0 9.5 4.9M18 11a6 6 0 0 1-.5 2.5M12 17v3.5M4 4l16 16',
  stop: 'M7 7h10v10H7z',
  smile: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM8.5 14c1.8 2.3 5.2 2.3 7 0M9 9.5h.01M15 9.5h.01',
  camera: 'M4 7.5h3.5L9 5h6l1.5 2.5H20V19H4zM12 9.7a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z',
  video: 'M4 7h11v10H4zM15 10.5l5-3v9l-5-3z',
  exit: 'M14 4H6v16h8M10.5 12H20M16.5 8.5 20 12l-3.5 3.5',
  car: 'M4 16.5v-4l2-5.5h12l2 5.5v4zM4 12.5h16M6 16.5v2M18 16.5v2M7.3 14.5h.01M16.7 14.5h.01',
  screen: 'M3.5 5.5h17v11h-17zM9 20h6M12 16.5V20',
  wheel: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM3.8 11h6.3M13.9 11h6.3M12 14v6.4',
  home: 'M3.5 11.5 12 4l8.5 7.5M6 9.6V20h12V9.6M10 20v-5.5h4V20',
  beach: 'M12.5 4C8 4 5 7 4.5 11l14.5 2C19.5 8.5 17 4.5 12.5 4zM12 12l-1.3 8M4 20.3h16',
  mountains: 'M3 19 9.5 7l4 7 2-3L21 19zM7.8 10.2l1.7 1.6 1.5-1.8',
  candle: 'M9.5 11h5v9h-5zM12 11V9M12 3.5c1.6 1.8 1.9 3 1.9 3.7a1.9 1.9 0 0 1-3.8 0c0-.7.3-1.9 1.9-3.7zM7 20h10',
  city: 'M4 20V9h6v11M10 20V4h6v16M16 20v-9h4v9M3 20h18M7 12.5h.01M7 16h.01M13 8h.01M13 12h.01M13 16h.01',
  sunset: 'M7 16a5 5 0 0 1 10 0M3.5 16h17M7 19.5h10M12 4.5v3M4.5 9l2 1.5M19.5 9l-2 1.5',
  lantern: 'M9 7h6l2 4-2 6H9l-2-6zM12 3.5V7M10 17v3.5M14 17v3.5',
  tree: 'M12 3.5 6.5 11H9l-4 5.5h14L15 11h2.5zM12 16.5v4',
  stars: 'M10 4.5l1.6 4.4L16 10.5l-4.4 1.6L10 16.5l-1.6-4.4L4 10.5l4.4-1.6zM17.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z',
  music: 'M9 17.5V6l10-2v11.5M6.5 15a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM16.5 13a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  games: 'M8 8h8a4.5 4.5 0 0 1 4.3 5.8l-.7 2.4a2 2 0 0 1-3.4.8L14.7 15H9.3l-1.5 2a2 2 0 0 1-3.4-.8l-.7-2.4A4.5 4.5 0 0 1 8 8zM8 10.5v3M6.5 12h3M15.5 12h.01M17.5 11h.01',
  idea: 'M9.5 17h5M10.5 20h3M12 3.5a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1h5c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3.5z',
  heart: 'M12 19.5C6.5 15.5 4 12.7 4 9.5a4 4 0 0 1 8-1.2 4 4 0 0 1 8 1.2c0 3.2-2.5 6-8 10z',
  turnleft: 'M8 5 4 9l4 4M4 9h9.5a5.5 5.5 0 0 1 0 11H9',
  turnright: 'm16 5 4 4-4 4M20 9h-9.5a5.5 5.5 0 0 0 0 11H15',
  undo: 'M4.5 5v5h5M5 10a7.5 7.5 0 1 1-.6 4.5',
  bin: 'M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10.5 10.5v5.5M13.5 10.5v5.5',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4',
  moon: 'M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z',
  none: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM6 6l12 12',
  match: 'M9.5 6a5.8 5.8 0 1 0 0 12 5.8 5.8 0 0 0 0-12zM14.5 6a5.8 5.8 0 1 1 0 12 5.8 5.8 0 0 1 0-12z',
};
export const ICON_NAMES = Object.keys(PATHS);
/** A line icon, hidden from screen readers: the words beside it say what it is. */
export function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'line-icon'); p.setAttribute('d', PATHS[name]); s.append(p); return s;
}
/** A button's icon and words, put in place of what it had. */
export function label(button, name, words) { if (button.dataset.label !== `${name}|${words}`) { button.dataset.label = `${name}|${words}`; button.replaceChildren(icon(name), words); button.classList.add('with-icon'); } return button; }
/** Words on a button that may begin with an icon's name: '[mic] Talk'. Without one, or with one that is not there, they are plain words. */
export function iconWords(button, text) {
  const [, name, rest] = /^\[(\w+)\] ?([^]*)$/.exec(text) ?? [];
  if (PATHS[name]) return label(button, name, rest);
  if (button.dataset?.label) { delete button.dataset.label; button.classList.remove('with-icon'); }
  button.textContent = text; return button;
}
