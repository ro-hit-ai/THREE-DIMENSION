// Live rooms and recording to video: each other person's voice, as it comes in on their line, goes into a video being recorded
// (record/hooks.js takes it in as a live stream). voice.playRemote is wrapped, not changed, so it works whether it is called with one
// person's stream, playRemote(stream), or with someone's id, playRemote(id, stream); null for the stream: that voice is gone.
import { recordStream } from '../record/hooks.js';

export function recordRoomVoices(voice) {
  const own = voice.playRemote, forget = new Map(); // who -> forget()
  voice.playRemote = (...args) => {
    const r = own.apply(voice, args);
    const stream = args.length > 1 ? args[1] : args[0], who = args.length > 1 ? args[0] : 'them';
    const was = forget.get(who);
    if (was?.stream !== stream) {
      was?.forget();
      forget.delete(who);
      if (stream) forget.set(who, { stream, forget: recordStream(stream, { label: `voice of ${who}` }) });
    }
    return r;
  };
  return () => { voice.playRemote = own; for (const f of forget.values()) f.forget(); forget.clear(); };
}
