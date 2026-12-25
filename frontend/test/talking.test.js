import test from 'node:test';
import assert from 'node:assert/strict';
import { Cancelled, clock, progressText, runTalkingJob, talkingChoice } from '../src/record/talking.js';

const ok = (body) => ({ ok: true, status: 200, body });
const job = (over = {}) => ({ id: 'j1', state: 'running', percent: 0, stage_text: 'starting', elapsed: 0, speech_seconds: 2.5, ...over });

/** A pretend backend: each poll returns the next answer; records the calls. */
function fakeApi(answers, { create = ok(job({ state: 'queued' })) } = {}) {
  const calls = [];
  return {
    calls,
    createTalkingJob: async (body) => { calls.push(['create', body]); return create; },
    getTalkingJob: async (id) => { calls.push(['get', id]); return answers.shift(); },
    deleteTalkingJob: async (id) => { calls.push(['delete', id]); return { ok: true, status: 204 }; },
    fetchBlob: async (url) => { calls.push(['blob', url]); return { size: 3, url }; },
  };
}
const fast = { sleep: async () => {}, every: 0 };

test('the choice explains what is missing, in order', () => {
  assert.match(talkingChoice(null, 'a').why, /Checking/);
  const off = talkingChoice({ available: false, reason: 'the talking-photo model is not set up' }, 'a');
  assert.equal(off.ok, false);
  assert.match(off.why, /not set up.*docs\/TALKING_PHOTO\.md/);
  assert.match(talkingChoice({ available: true }, null).why, /Upload a photo/);
  assert.deepEqual(talkingChoice({ available: true }, 'a'), { ok: true, why: '' });
});

test('progress text', () => {
  assert.equal(clock(125.7), '2:05');
  assert.match(progressText(job({ state: 'queued' })), /Waiting/);
  assert.equal(progressText(job({ percent: 42, stage_text: 'drawing the frames', elapsed: 61 })), 'Making the photo video: 42 %, drawing the frames (1:01 so far)');
});

test('a job is followed until its video is fetched, then deleted on the backend', async () => {
  const seen = [];
  const api = fakeApi([ok(job({ percent: 40 })), ok(job({ state: 'done', percent: 100, video_url: '/api/talking/jobs/j1/video' }))]);
  const r = await runTalkingJob({ api, avatarId: 'a', speechId: 's', sharpen: true, speed: 'quick', onProgress: (j) => seen.push(j.percent), ...fast });
  assert.equal(r.blob.url, '/api/talking/jobs/j1/video');
  assert.equal(r.job.speech_seconds, 2.5);
  assert.deepEqual(seen, [0, 40, 100]);
  assert.deepEqual(api.calls[0], ['create', { avatar_id: 'a', speech_id: 's', sharpen: true, speed: 'quick' }]);
  assert.deepEqual(api.calls.at(-1), ['delete', 'j1']);
});

test('a failed job throws its reason and is still deleted', async () => {
  const api = fakeApi([ok(job({ state: 'failed', error: 'the model found no face it could use in this photo' }))]);
  await assert.rejects(runTalkingJob({ api, avatarId: 'a', speechId: 's', ...fast }), /no face/);
  assert.deepEqual(api.calls.at(-1), ['delete', 'j1']);
});

test('cancelling stops polling and deletes the job', async () => {
  let n = 0;
  const api = fakeApi([ok(job()), ok(job()), ok(job())]);
  await assert.rejects(runTalkingJob({ api, avatarId: 'a', speechId: 's', isCancelled: () => ++n > 2, ...fast }), Cancelled);
  assert.ok(api.calls.filter(([c]) => c === 'get').length <= 1);
  assert.deepEqual(api.calls.at(-1), ['delete', 'j1']);
});

test('a refused start says why and leaves nothing to delete', async () => {
  const api = fakeApi([], { create: { ok: false, status: 409, body: { error: { message: 'A talking-photo video is already being made.' } } } });
  await assert.rejects(runTalkingJob({ api, avatarId: 'a', speechId: 's', ...fast }), /already being made/);
  assert.equal(api.calls.length, 1);
});

test('a backend that forgot the job (restarted) is said in plain words', async () => {
  const api = fakeApi([{ ok: false, status: 404, body: null }]);
  await assert.rejects(runTalkingJob({ api, avatarId: 'a', speechId: 's', ...fast }), /interrupted. Please start it again/);
});
