// A line at the top of the stage for a moment: why a button did nothing ("Finish the video first."). A tooltip alone is not seen.
let line = null, gone = 0;
export function notice(text, doc = document) {
  if (!line) { line = Object.assign(doc.createElement('p'), { id: 'notice', hidden: true }); line.setAttribute('role', 'status'); doc.body.append(line); }
  line.hidden = false; line.textContent = text;
  clearTimeout(gone); gone = setTimeout(() => { line.hidden = true; }, 3500);
}
