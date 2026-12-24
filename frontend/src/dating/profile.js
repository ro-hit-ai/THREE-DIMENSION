// A dating profile while it is filled in (docs/DATING_PROFILES.md): the draft, the steps of the sign-up, the same checks as the backend
// (backend/app/dating.py, which has the last word), and turning the draft into what the API takes and back. No DOM here, so the tests run it.

export const STEPS = [
  { id: 'about', title: 'About you' },
  { id: 'wants', title: 'Who you want to meet' },
  { id: 'questions', title: 'Questions' },
  { id: 'interests', title: 'Interests' },
  { id: 'private', title: 'Private (optional)' },
  { id: 'save', title: 'Avatar and save' },
];
const FIELD_STEP = {
  display_name: 'about', birth_date: 'about', gender: 'about', city: 'about', languages: 'about', consent: 'about',
  wants_genders: 'wants', age_range: 'wants', travel_km: 'wants', intent: 'wants',
  answers: 'questions', interests: 'interests', sensitive: 'private', avatar_id: 'save', avatar_look: 'save', intro: 'save', intro_voice: 'save',
};
/** The step a field of the backend's answer belongs to ('answers.3' -> 'questions'). */
export const stepOf = (field) => FIELD_STEP[String(field).split('.')[0]] ?? 'save';

const STORE = 'datingProfile';
/** { id, key } of this browser's own profile, or null. */
export function loadMe(storage) {
  try {
    const me = JSON.parse(storage.getItem(STORE) ?? 'null');
    return me && /^[0-9a-f]{32}$/.test(me.id) && typeof me.key === 'string' && me.key ? { id: me.id, key: me.key } : null;
  } catch { return null; }
}
export const saveMe = (storage, me) => storage.setItem(STORE, JSON.stringify({ id: me.id, key: me.key }));
export const forgetMe = (storage) => storage.removeItem(STORE);

const DRAFT = 'datingDraft';
/** A sign-up that is not finished yet, so a reload does not lose it. For session storage: it is gone when the tab is closed. */
export const keepDraft = (session, draft, step) => { try { session.setItem(DRAFT, JSON.stringify({ draft, step })); } catch { /* full or blocked: only not kept */ } };
export const dropDraft = (session) => { try { session.removeItem(DRAFT); } catch { /* as above */ } };
export function keptDraft(session) {
  try {
    const { draft, step } = JSON.parse(session.getItem(DRAFT)), empty = emptyDraft();
    if (Object.keys(empty).some((k) => empty[k] !== null && (typeof draft[k] !== typeof empty[k] && !k.startsWith('age_') && k !== 'travel_km' || Array.isArray(draft[k]) !== Array.isArray(empty[k])))) return null;
    return { draft: { ...empty, ...draft }, step: Number.isInteger(step) && step >= 0 && step < STEPS.length ? step : 0 };
  } catch { return null; }
}

export function emptyDraft() {
  return {
    display_name: '', birth_date: '', gender: '', city: '', languages: [], consent: false,
    wants_genders: [], age_min: 18, age_max: 35, travel_km: 25, intent: '',
    answers: {}, // question id -> { answer, accepted: [...], importance }
    interests: [],
    sensitive: {}, // field id -> { on, answer, accepted, importance }; only those with on go to the backend
    avatar_id: null, link_avatar: true,
    look: null, show_look: true, // the avatar on their card (look.js)
    intro: '', intro_voice: '', // what it says there (intro.js); no voice: one that fits
  };
}

const CONTACT = /(?:\d[\s().+-]*){7,}|@\S|\S@|https?:|www\./i;
/** Why this hello cannot be saved, or null. The backend checks the same (backend/app/dating.py). */
export function introProblem(text, most = 160) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if ([...t].length > most) return `Keep your hello to ${most} characters.`;
  if (CONTACT.test(t)) return 'Leave phone numbers, emails and links out of your hello: everyone who sees your card can read it.';
  return t && !/\p{L}/u.test(t) ? 'Your hello needs some words to say.' : null;
}

/** Whole years from an ISO birth date to `today`, or null when it is not a date. */
export function ageOn(birth, today = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth ?? '');
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const t = [today.getFullYear(), today.getMonth() + 1, today.getDate()];
  return t[0] - y - (t[1] < mo || (t[1] === mo && t[2] < d) ? 1 : 0);
}

/** Adds or removes `id` in `list`; adding stops at `max`. Returns whether the list now holds it. */
export function toggle(list, id, on, max = Infinity) {
  const i = list.indexOf(id);
  if (on && i < 0 && list.length < max) list.push(id);
  if (!on && i >= 0) list.splice(i, 1);
  return list.includes(id);
}

/** Sets the person's own answer to a question; a first answer accepts every answer and matters "somewhat" until they say otherwise. */
export function setAnswer(entries, question, answer) {
  if (!answer) { delete entries[question.id]; return null; }
  const e = entries[question.id] ??= { accepted: question.answers.map((a) => a.id), importance: 'somewhat' };
  e.answer = answer;
  return e;
}

export const countAnswered = (draft) => Object.values(draft.answers).filter((a) => a?.answer).length;

/**
 * The same checks as the backend, so most mistakes show before saving. { field: message }; empty when it can be sent.
 * @param signingUp the consent box is needed only for a new profile
 */
export function checkDraft(draft, options, { today = new Date(), signingUp = true } = {}) {
  const L = options.limits, problems = {};
  const ids = (list) => list.map((x) => x.id);
  if (!draft.display_name.trim()) problems.display_name = 'Give the name others will see.';
  const age = ageOn(draft.birth_date, today);
  if (age === null || age > 120 || age < 0) problems.birth_date = 'Give your birth date.';
  else if (age < L.min_age) problems.birth_date = `You must be ${L.min_age} or older.`;
  if (!ids(options.genders).includes(draft.gender)) problems.gender = 'Pick your gender.';
  if (!draft.city.trim()) problems.city = 'Give your city.';
  if (!draft.languages.length) problems.languages = 'Pick at least one language you speak.';
  if (signingUp && !draft.consent) problems.consent = 'Tick the box to agree that your profile is stored on this computer.';
  if (!draft.wants_genders.length) problems.wants_genders = 'Pick who you would like to meet.';
  const lo = Number(draft.age_min), hi = Number(draft.age_max);
  if (!(Number.isInteger(lo) && Number.isInteger(hi) && L.min_age <= lo && lo <= hi && hi <= L.max_age)) problems.age_range = `Ages from ${L.min_age} to ${L.max_age}, the lower one first.`;
  const km = Number(draft.travel_km);
  if (!(Number.isInteger(km) && km >= 1 && km <= L.max_travel_km)) problems.travel_km = `From 1 to ${L.max_travel_km} km.`;
  if (!ids(options.intents).includes(draft.intent)) problems.intent = 'Pick what you are looking for.';
  const answered = countAnswered(draft);
  if (answered < L.min_answers) problems.answers = `Answer at least ${L.min_answers} questions (${answered} so far).`;
  else if (Object.values(draft.answers).some((a) => a?.answer && !a.accepted.length)) problems.answers = 'Each answered question needs at least one answer you accept.';
  if (draft.interests.length > L.max_interests) problems.interests = `Pick at most ${L.max_interests} interests.`;
  if (Object.values(draft.sensitive).some((s) => s?.on && (!s.answer || !s.accepted?.length))) problems.sensitive = 'A private field you turned on needs your answer and at least one you accept.';
  const hello = introProblem(draft.intro, L.max_intro);
  if (hello) problems.intro = hello;
  return problems;
}

/** What POST and PUT /api/dating/profiles take, in the backend's order. `currentAvatar`: the avatar on the stage now, if any. */
export function toBody(draft, options, { currentAvatar = null, signingUp = true } = {}) {
  const shape = (q, e) => ({ question_id: q.id, answer: e.answer, accepted: q.answers.map((a) => a.id).filter((id) => e.accepted.includes(id)), importance: e.importance });
  const body = {
    display_name: draft.display_name.trim(), birth_date: draft.birth_date, gender: draft.gender,
    wants_genders: [...draft.wants_genders], age_min: Number(draft.age_min), age_max: Number(draft.age_max),
    city: draft.city.trim(), travel_km: Number(draft.travel_km), languages: [...draft.languages], intent: draft.intent,
    answers: options.questions.filter((q) => draft.answers[q.id]?.answer).map((q) => shape(q, draft.answers[q.id])),
    interests: [...draft.interests],
    sensitive: options.sensitive.filter((q) => draft.sensitive[q.id]?.on && draft.sensitive[q.id].answer).map((q) => shape(q, draft.sensitive[q.id])),
    avatar_id: draft.link_avatar ? currentAvatar ?? draft.avatar_id ?? null : null,
    avatar_look: draft.show_look ? draft.look : null,
    intro: draft.intro.trim(), intro_voice: draft.intro_voice || null,
  };
  if (signingUp) body.consent = !!draft.consent;
  return body;
}

/** A saved profile (the owner's view) as a draft to edit. */
export function fromProfile(p) {
  const entries = (list) => Object.fromEntries((list ?? []).map((a) => [a.question_id, { answer: a.answer, accepted: [...a.accepted], importance: a.importance }]));
  return {
    ...emptyDraft(),
    display_name: p.display_name, birth_date: p.birth_date, gender: p.gender, city: p.city, languages: [...p.languages], consent: true,
    wants_genders: [...p.wants_genders], age_min: p.age_min, age_max: p.age_max, travel_km: p.travel_km, intent: p.intent,
    answers: entries(p.answers), interests: [...p.interests],
    sensitive: Object.fromEntries(Object.entries(entries(p.sensitive)).map(([k, v]) => [k, { on: true, ...v }])),
    avatar_id: p.avatar_id ?? null, link_avatar: !!p.avatar_id,
    look: p.avatar_look ?? null, show_look: !!p.avatar_look, intro: p.intro ?? '', intro_voice: p.intro_voice ?? '',
  };
}
