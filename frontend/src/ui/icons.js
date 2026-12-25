// The line icons for buttons and lists: one stroke, the colour of the words beside them (as in the main menu). Emoji are for what people send each other.
const PATHS = {
  hanger: 'M12 9V7.4a2 2 0 1 0-2-2M12 9l8.4 6.2c1.1.8.5 2.6-.9 2.6h-15c-1.4 0-2-1.8-.9-2.6z',
  scissors: 'M6 3.8a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8zM6 15.4a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8zM8 7.6 20 18M8 16.4 20 6',
  shirt: 'M8.6 4 4 6.4 5.4 11l2.1-.7V20h9v-9.7l2.1.7L20 6.4 15.4 4a3.5 3.5 0 0 1-6.8 0z',
  glasses: 'M3 14a3.4 3.4 0 1 0 6.8 0A3.4 3.4 0 0 0 3 14zM14.2 14a3.4 3.4 0 1 0 6.8 0 3.4 3.4 0 0 0-6.8 0zM9.8 13.6c1.2-1 3.2-1 4.4 0M3.1 13 5 7.5M20.9 13 19 7.5',
  gem: 'M7 4.5h10l4 5L12 20 3 9.5zM3 9.5h18M9 9.5l3 10.5 3-10.5-3-5z',
  picture: 'M4 5h16v14H4zM4 16l4.5-4.5 4 4L15 13l5 4.5M15.6 9h.01',
  shuffle: 'M4 7h3c4.5 0 5 10 9.5 10H20M4 17h3c1.7 0 2.8-1.5 3.7-3.3M13 10.2C13.9 8.5 14.9 7 16.5 7H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5',
  bookmark: 'M7 4h10v16l-5-3.6L7 20z',
  compass: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM15.5 8.5l-2 5-5 2 2-5z',
  people: 'M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3.5 19c0-3.3 2.2-5 5.5-5s5.5 1.7 5.5 5M15.5 5.3a3 3 0 0 1 0 5.5M17 14.3c2.2.5 3.5 2.1 3.5 4.7',
  walk: 'M13 3.5a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM12.5 9.5 10.5 14l3.5 2.5 1 4M10.5 14 9 17.5 6.5 20M12.5 9.5 9.5 10.5 8 13M12.5 9.5l2 2.5 3 .8',
  meet: 'M7 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM17 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM2.8 19c0-3 1.7-4.7 4.2-4.7 1.8 0 3 .7 3.7 2M21.2 19c0-3-1.7-4.7-4.2-4.7-1.8 0-3 .7-3.7 2',
  sofa: 'M6 11V8.5A2.5 2.5 0 0 1 8.5 6h7A2.5 2.5 0 0 1 18 8.5V11M3.5 12.5a1.8 1.8 0 0 1 3.5 0V14h10v-1.5a1.8 1.8 0 0 1 3.5 0V18h-17zM6 18v2M18 18v2',
  message: 'M4 5.5h16v11h-9L7 20v-3.5H4z',
  wave: 'M8 13V6.5a1.3 1.3 0 0 1 2.6 0V11M10.6 11V5a1.3 1.3 0 0 1 2.6 0v6M13.2 11V6.3a1.3 1.3 0 0 1 2.6 0V13l1.3-1.7c1-1.3 2.7-.2 2 1.2-1.4 3-2.7 7.5-7.1 7.5C9 20 7 18 6 15.5l-1.3-3.2c-.6-1.5 1.3-2.3 2.1-1L8 13',
  paw: 'M12 12.5c-2.5 0-5 2.5-5 4.8 0 1.5 1.2 2.2 2.5 2.2 1 0 1.5-.5 2.5-.5s1.5.5 2.5.5c1.3 0 2.5-.7 2.5-2.2 0-2.3-2.5-4.8-5-4.8zM5.5 9.5v1.5M9.5 5.5V8M14.5 5.5V8M18.5 9.5v1.5',
};
export const ICON_NAMES = Object.keys(PATHS);
/** A line icon, hidden from screen readers: the words beside it say what it is. */
export function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'line-icon'); p.setAttribute('d', PATHS[name]); s.append(p); return s;
}
/** A button's icon and words, put in place of what it had. */
export function label(button, name, words) { if (button.dataset.label !== `${name}|${words}`) { button.dataset.label = `${name}|${words}`; button.replaceChildren(icon(name), words); button.classList.add('with-icon'); } return button; }
