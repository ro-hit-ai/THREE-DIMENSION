// Reporting someone (docs/DATING_SAFETY.md): the form, used on a date (dateView.js) and on a card or in a chat (people.js).
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; }

const LINES = 20, LINE_MAX = 300;
/** The last lines of a live room's log (rooms/meet.js) as a report takes them: only what one of the two said or typed. own: what our avatar said, which the log does not have. */
export const linesOf = (log, own = []) => [...(log ?? []), ...own].sort((a, b) => a.at - b.at).filter((l) => /^(me|them)(-said)?$/.test(l.who) && l.text?.trim()).slice(-LINES).map((l) => ({ mine: l.who.startsWith('me'), text: l.text.slice(0, LINE_MAX) }));

/**
 * @param name whom; reasons [{ id, label }]; lines: what was said on the date, or none
 * @param chat false: the two have no messages with each other in Dating (someone from the avatar world)
 * @param send ({ reason, note, lines, block }) -> null, or why it did not work; back () -> leaves the form without sending
 */
export function reportForm({ name, reasons, lines = [], send, back, chat = true }) {
  const pick = el('div', { className: 'dating-reasons', role: 'radiogroup' });
  pick.setAttribute('aria-label', 'What happened');
  let reason = '';
  const go = el('button', { type: 'submit', className: 'primary', textContent: 'Send report', disabled: true });
  for (const r of reasons) {
    const i = el('input', { type: 'radio', name: 'dating-reason', value: r.id });
    i.addEventListener('change', () => { reason = r.id; go.disabled = false; });
    pick.append(el('label', { className: 'dating-chip' }, i, el('span', { textContent: r.label })));
  }
  const note = el('textarea', { rows: 2, maxLength: 500 }), block = el('input', { type: 'checkbox', checked: true }), wrong = el('p', { className: 'dating-wrong', hidden: true });
  wrong.setAttribute('role', 'alert');
  const cancel = el('button', { type: 'button', textContent: 'Back' });
  cancel.addEventListener('click', back);
  const form = el('form', { className: 'dating-report' }, el('h3', { textContent: `Report ${name}`, tabIndex: -1 }),
    el('p', { className: 'hint', textContent: `${name} is not told. The people who run this test see your reason, your note${lines.length ? `, the last lines of this ${chat ? 'hangout' : 'walk'}` : ''}${chat ? ' and your last messages with each other' : ''}.` }),
    pick, el('label', { className: 'dating-field' }, el('span', { textContent: 'What happened? (optional)' }), note),
    el('label', { className: 'consent' }, block, el('span', { textContent: `Also block ${name}. You will not see each other any more${chat ? ', and your messages are deleted from your chat' : ''}.` })), wrong,
    el('div', { className: 'row' }, cancel, go));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!reason || go.disabled) return;
    go.disabled = true;
    const why = await send({ reason, note: note.value.trim(), lines, block: block.checked });
    if (why) { wrong.textContent = why; wrong.hidden = false; go.disabled = false; }
  });
  return form;
}
