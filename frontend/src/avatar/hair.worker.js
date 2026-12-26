// Builds one head of hair beside the page (hairAhead.js).
import { buildFor, herOwn } from './hairAhead.js';

self.onmessage = ({ data }) => {
  const hair = data.own ? herOwn(data.style) : buildFor(data.style, data.figure);
  self.postMessage(hair, [...new Set(Object.values(hair).filter(ArrayBuffer.isView).map((v) => v.buffer))]);
};
