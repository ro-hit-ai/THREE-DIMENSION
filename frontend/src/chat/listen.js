// Speaking to the avatar: the browser's own speech recognition (the Web Speech API) turns what you say into text.
// Chrome and Edge do this on their makers' servers unless the browser can do it on the computer (newer Chrome, processLocally),
// so the panel says which it is. Nothing here sends anything itself. The recogniser class is passed in, so this is tested without a browser.
//
//   const ear = createListener(window.SpeechRecognition || window.webkitSpeechRecognition, { lang: 'en-US' });
//   ear.supported; await ear.where();   // 'device' | 'server' | null
//   const text = await ear.listen({ onPartial });   // '' when nothing was heard; rejects with a plain message on an error
//   ear.cancel();

const ERRORS = {
  'not-allowed': 'The browser is not allowed to use the microphone. Allow it in the address bar, then try again.',
  'service-not-allowed': 'The browser is not allowed to turn speech into text here.',
  'audio-capture': 'No microphone was found.',
  network: 'Speech to text needs the internet in this browser, and it could not be reached.',
  'language-not-supported': 'This language is not supported by the browser.',
};

export function createListener(Recognition, { lang = 'en-US' } = {}) {
  let active = null;
  let local = null; // whether the browser said it can listen on the computer

  async function where() {
    if (!Recognition) return null;
    if (local === null) {
      local = false;
      try { // newer Chrome: speech to text on the computer, once its language pack is there
        if (typeof Recognition.available === 'function') local = (await Recognition.available({ langs: [lang], processLocally: true })) === 'available';
      } catch { local = false; }
    }
    return local ? 'device' : 'server';
  }

  function listen({ onPartial } = {}) {
    if (!Recognition) return Promise.reject(new Error('This browser cannot turn speech into text. Use Chrome or Edge, or type instead.'));
    cancel();
    return where().then(() => new Promise((resolve, reject) => {
      const r = new Recognition();
      active = r;
      r.lang = lang;
      r.interimResults = true;
      r.continuous = false; // one thing said, then it stops by itself after a pause
      r.maxAlternatives = 1;
      if (local) try { r.processLocally = true; } catch { /* older browser */ }
      let finalText = '', settled = false;
      const done = (fn, v) => { if (settled) return; settled = true; if (active === r) active = null; fn(v); };
      r.onresult = (e) => {
        let partial = '';
        for (let i = e.resultIndex ?? 0; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) finalText += res[0].transcript;
          else partial += res[0].transcript;
        }
        onPartial?.((finalText + partial).trim());
      };
      r.onerror = (e) => {
        if (e.error === 'no-speech' || e.error === 'aborted') done(resolve, finalText.trim());
        else done(reject, new Error(ERRORS[e.error] ?? `Speech to text stopped (${e.error}).`));
      };
      r.onend = () => done(resolve, finalText.trim());
      try { r.start(); } catch (err) { done(reject, new Error(`Speech to text could not start (${err.message}).`)); }
    }));
  }

  function cancel() {
    const r = active;
    active = null;
    try { r?.abort(); } catch { /* already stopped */ }
  }

  return { supported: !!Recognition, where, listen, cancel, get listening() { return !!active; } };
}
