// Live rooms: the direct connection between the two pages (WebRTC). Two data channels, one voice line and one for video:
//   'state'  unordered, never resent: the avatar's live state 20 times a second (a late frame is worth nothing, the next one comes)
//   'events' ordered and reliable: gestures, moods, chat, the look of the avatar, the photo face in parts
//   video    one line both ways, empty unless both want it on a date (dating/video.js)
//   audio    one line both ways; what goes on it (the avatar's speech, or the microphone) is swapped without a new handshake (replaceTrack)
// The one who was in the room first makes the offer; the other answers. The handshake (offer, answer, network addresses) goes through the
// room server as `relay` messages. No DOM: RTCPeerConnection is passed in, so the tests use a stand-in.

/**
 * @param send (data) -> relays data to the other page through the room server
 * @param on { state(s), message(obj), track(stream), video(stream) }: s = 'connecting' | 'direct' | 'failed' | 'closed'
 * @param offerer true: this side starts the handshake
 */
export function createPeer({ send, on, offerer, iceServers = [], RTCPeerConnectionImpl = globalThis.RTCPeerConnection }) {
  const pc = new RTCPeerConnectionImpl({ iceServers });
  const channels = {};
  let audio = null, pendingTrack = null, video = null, pendingVideo = null, closed = false, early = [], state = 'connecting';
  const setState = (s) => { if (s !== state && !closed) { state = s; on.state?.(s); } };

  function wire(ch) {
    channels[ch.label] = ch;
    ch.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } on.message?.(m, ch.label); };
    ch.onopen = () => { if (channels.state?.readyState === 'open' && channels.events?.readyState === 'open') setState('direct'); };
    ch.onclose = () => { if (!closed) setState('failed'); };
  }
  pc.ondatachannel = (ev) => wire(ev.channel);
  pc.onicecandidate = (ev) => { if (ev.candidate) send({ candidate: ev.candidate.toJSON?.() ?? ev.candidate }); };
  pc.ontrack = (ev) => { // a track put on the line with replaceTrack comes without a stream of its own: make one to play it in
    const stream = ev.streams?.[0] ?? (globalThis.MediaStream ? new MediaStream([ev.track]) : null);
    if (ev.track.kind === 'video') on.video?.(stream); else on.track?.(stream, ev.track);
  };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') setState('failed'); };

  async function useAudio(t) {
    audio = t;
    if (pendingTrack) await audio.sender.replaceTrack(pendingTrack).catch(() => {});
  }

  async function useVideo(t) {
    video = t;
    if (pendingVideo) await video.sender.replaceTrack(pendingVideo).catch(() => {});
  }

  async function start() {
    wire(pc.createDataChannel('state', { ordered: false, maxRetransmits: 0 }));
    wire(pc.createDataChannel('events', { ordered: true }));
    await useAudio(pc.addTransceiver('audio', { direction: 'sendrecv' }));
    await useVideo(pc.addTransceiver('video', { direction: 'sendrecv' }));
    await pc.setLocalDescription(await pc.createOffer());
    send({ sdp: pc.localDescription.toJSON?.() ?? pc.localDescription });
  }

  return {
    /** A relay message from the other page: their offer or answer, or one of their network addresses. */
    async signal(data) {
      if (closed || !data) return;
      try {
        if (data.sdp) {
          await pc.setRemoteDescription(data.sdp);
          if (data.sdp.type === 'offer') {
            const line = (kind) => pc.getTransceivers().find((x) => (x.receiver?.track?.kind ?? x.kind) === kind);
            const t = line('audio'), v = line('video');
            if (t) { t.direction = 'sendrecv'; await useAudio(t); }
            if (v) { v.direction = 'sendrecv'; await useVideo(v); }
            await pc.setLocalDescription(await pc.createAnswer());
            send({ sdp: pc.localDescription.toJSON?.() ?? pc.localDescription });
          }
          for (const c of early.splice(0)) await pc.addIceCandidate(c).catch(() => {});
        } else if (data.candidate) {
          if (!pc.remoteDescription) early.push(data.candidate); else await pc.addIceCandidate(data.candidate).catch(() => {});
        }
      } catch (e) { console.warn('rooms: handshake', e); setState('failed'); }
    },
    start() { if (offerer) start().catch((e) => { console.warn('rooms: offer', e); setState('failed'); }); },
    /** Sends on a channel; false when that channel is not open (the caller sends through the room server instead). */
    send(label, obj) {
      const ch = channels[label];
      if (ch?.readyState !== 'open') return false;
      if (label === 'state' && ch.bufferedAmount > 64 * 1024) return true; // a slow line: skip this frame rather than pile them up
      try { ch.send(JSON.stringify(obj)); return true; } catch { return false; }
    },
    /** What goes out on the voice line: a MediaStreamTrack, or null for silence. */
    setAudioTrack(track) {
      pendingTrack = track;
      return audio ? audio.sender.replaceTrack(track).catch(() => {}) : Promise.resolve();
    },
    /** What goes out on the video line: a MediaStreamTrack, or null for nothing. */
    setVideoTrack(track) {
      pendingVideo = track;
      return video ? video.sender.replaceTrack(track).catch(() => {}) : Promise.resolve();
    },
    get state() { return state; },
    get open() { return channels.events?.readyState === 'open'; },
    /** For the voice's timing (timeline.js lagFromStats). */
    stats() { return pc.getStats(); },
    close() { closed = true; for (const ch of Object.values(channels)) { try { ch.close(); } catch { /* */ } } try { pc.close(); } catch { /* */ } },
  };
}
