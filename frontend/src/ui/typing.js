// Writing on a phone: the keyboard takes about 300 px, so the menu, the title and the round buttons make room for the words (the rules are in responsive.css).
// The page gets lower while the keyboard is there (interactive-widget in index.html); a browser that lies the keyboard over the page instead (iPhone) stays as it is.
export const KEYBOARD = 150; // px lower than the page was at this width: more than the browser's own address row

const WRITES = new Set(['text', 'search', 'email', 'password', 'url', 'tel', 'number']);
export const isField = (el) => !!el && (el.tagName === 'TEXTAREA' || el.isContentEditable === true || (el.tagName === 'INPUT' && WRITES.has(el.type || 'text')));

/** Whether `pressed` is the Send of the message one is writing in `field` (a field that says so with enterkeyhint="send", or a chat with a friend). */
export const keepsWriting = (field, pressed) => !!field?.form && (field.enterKeyHint === 'send' || !!field.form.matches?.('.dating-write')) && pressed?.closest?.('button')?.form === field.form && pressed.closest('button').type === 'submit';

/** -> (width, height, field) => whether the keyboard is there. The highest page at this width is the one without it. */
export function createKeyboard() {
  let wide = 0, high = 0;
  return (width, height, field) => {
    if (width !== wide) { wide = width; high = height; } // turned round, or another window
    high = Math.max(high, height);
    return field && high - height >= KEYBOARD;
  };
}

export function initTyping({ doc = document, win = window } = {}) {
  const there = createKeyboard();
  // only when the size changes: a press on Send takes the field's focus away, and nothing may move under the finger
  const look = () => {
    const writes = there(win.innerWidth, win.innerHeight, isField(doc.activeElement));
    doc.body.classList.toggle('typing', writes);
    for (const list of doc.querySelectorAll('.dating-chat, .world-log, .world-said')) list.scrollTop = list.scrollHeight; // the last words stay in sight
    if (writes) doc.activeElement.scrollIntoView?.({ block: 'nearest' });
  };
  look(); win.addEventListener('resize', look);
  // Send leaves the writing where it is, so the keyboard stays for the next message
  doc.addEventListener('mousedown', (e) => { if (keepsWriting(doc.activeElement, e.target)) e.preventDefault(); });
}
if (typeof document !== 'undefined') initTyping();
