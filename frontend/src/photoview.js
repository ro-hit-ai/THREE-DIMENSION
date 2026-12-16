// Pure helpers for the upload panel (no DOM), so they can be unit-tested.

/** Convert a face box in image pixels to CSS percentages inside the image. */
export function boxToPercent(box, image) {
  const [x, y, w, h] = box;
  return {
    left: (x / image.width) * 100,
    top: (y / image.height) * 100,
    width: (w / image.width) * 100,
    height: (h / image.height) * 100,
  };
}

export function pointToPercent(pt, image) {
  return { left: (pt[0] / image.width) * 100, top: (pt[1] / image.height) * 100 };
}

const ICON = { pass: '✓', fail: '✗', skip: '–' };
const WORD = { pass: 'Pass', fail: 'Fail', skip: 'Skipped' };

export function checkView(check) {
  return { status: check.status, icon: ICON[check.status] ?? '?', word: WORD[check.status] ?? check.status,
    label: check.label, message: check.message };
}

/** Client-side pre-check so obviously wrong files fail fast. The server is the authority. */
export function precheckFile(file, maxMb = 10) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'Please choose a JPG, PNG or WebP photo.';
  if (file.size > maxMb * 1024 * 1024) return `That file is larger than ${maxMb} MB.`;
  return null;
}

/** Turn an API error body into one readable sentence. */
export function errorMessage(body, status) {
  return body?.error?.message ?? `Upload failed (HTTP ${status}).`;
}
