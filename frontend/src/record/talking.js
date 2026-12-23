// The talking photo: the backend moves the face in the uploaded photo to the speech with a neural model (SadTalker), so every frame is
// made from the photo's own pixels. It takes minutes without an NVIDIA graphics card, so the backend makes it in the background and
// this asks how far it has got. See docs/TALKING_PHOTO.md. Kept free of the page (the calls are passed in) so it can be tested in node.

export class Cancelled extends Error {}

/** Whether the photo video can be made now, and if not, what to tell the user. */
export function talkingChoice(status, avatarId) {
  if (!status) return { ok: false, why: 'Checking whether the photo video is set up...' };
  if (!status.available) return { ok: false, why: `Photo video is not set up on this computer: ${status.reason ?? 'unknown reason'}. See docs/TALKING_PHOTO.md.` };
  if (!avatarId) return { ok: false, why: 'Upload a photo first: the photo video moves the face in your photo.' };
  return { ok: true, why: '' };
}

export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** One line about a job that is being made. */
export function progressText(job) {
  if (!job) return 'Starting the photo video...';
  if (job.state === 'queued') return 'Waiting to start the photo video...';
  return `Making the photo video: ${job.percent} %, ${job.stage_text} (${clock(job.elapsed ?? 0)} so far)`;
}

const message = (r, fallback) => r?.body?.error?.message ?? fallback;

/**
 * Makes one photo video and returns { blob, job }. The job is deleted on the backend afterwards (also when it fails or is cancelled),
 * so the photo and speech copies it holds do not stay behind.
 *   api: { createTalkingJob(body), getTalkingJob(id), deleteTalkingJob(id), fetchBlob(url) }
 *   onProgress(job), isCancelled(): checked between polls, sleep(ms) and every (ms between polls) can be swapped for tests.
 */
export async function runTalkingJob({ api, avatarId, speechId, sharpen = false, speed = 'normal', onProgress = () => {}, isCancelled = () => false,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)), every = 1000 }) {
  const made = await api.createTalkingJob({ avatar_id: avatarId, speech_id: speechId, sharpen, speed });
  if (!made.ok) throw new Error(message(made, 'the photo video could not be started'));
  const id = made.body.id;
  let job = made.body;
  try {
    onProgress(job);
    for (;;) {
      if (isCancelled()) throw new Cancelled();
      await sleep(every);
      if (isCancelled()) throw new Cancelled();
      const r = await api.getTalkingJob(id);
      if (!r.ok) throw new Error(r.status === 404 ? 'the backend forgot the job (was it restarted?)' : message(r, 'the backend did not answer'));
      job = r.body;
      onProgress(job);
      if (job.state === 'done') return { blob: await api.fetchBlob(job.video_url), job };
      if (job.state === 'failed') throw new Error(job.error || 'the model failed');
      if (job.state === 'cancelled') throw new Cancelled();
    }
  } finally {
    await api.deleteTalkingJob(id);
  }
}
