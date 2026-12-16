// Pure helpers for the upload panel (no DOM), so they can be unit-tested.

/**
 * Where a picture of natural size (iw x ih) is drawn inside a box (bw x bh) with object-fit: contain: the whole picture,
 * never cropped, centred, with empty bands on the shorter side. Returns the drawn rectangle in box pixels.
 */
export function containRect(iw, ih, bw, bh) {
  if (!(iw > 0 && ih > 0 && bw > 0 && bh > 0)) return { left: 0, top: 0, width: 0, height: 0 };
  const k = Math.min(bw / iw, bh / ih);
  const width = iw * k, height = ih * k;
  return { left: (bw - width) / 2, top: (bh - height) / 2, width, height };
}

/**
 * Square region of the photo to show as the face thumbnail: centred on the face box, `margin` times its larger side,
 * shifted (and shrunk if it must be) to stay inside the photo. Everything in photo pixels.
 */
export function cropSquare(box, image, margin = 1.5) {
  const [x, y, w, h] = box;
  const side = Math.min(Math.max(w, h) * margin, image.width, image.height);
  const cx = x + w / 2, cy = y + h / 2;
  const sx = Math.min(Math.max(cx - side / 2, 0), image.width - side);
  const sy = Math.min(Math.max(cy - side / 2, 0), image.height - side);
  return { sx, sy, sw: side, sh: side };
}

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

const ICON = { pass: '✓', warn: '!', fail: '✗', skip: '–' };
const WORD = { pass: 'Pass', warn: 'Warning', fail: 'Fail', skip: 'Skipped' };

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
