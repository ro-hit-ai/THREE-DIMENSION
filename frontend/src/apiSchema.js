// The backend and the page must agree on the API (spec fields, response fields). The backend reports its number in /api/health ("schema"); a backend
// that was started before a change reports an older number, or none at all. Keep EXPECTED_API_SCHEMA equal to API_SCHEMA in backend/app/config.py.
export const EXPECTED_API_SCHEMA = 23; // 23: /api/dating face reveal; 22: /api/dating video on a date; 21: /api/dating reports with a note and the last lines (POST), report_reasons in the options; 20: /api/dating dates and reports; 19: /api/dating people carry today and wildcard; 18: /api/dating profiles carry intro and intro_voice, what the avatar says on the card; 17: /api/dating profiles carry avatar_look, the avatar on the card; 16: /api/dating photos step by step, has_avatar in place of avatar_id for others; 15: /api/dating meeting again after a date; 14: /api/dating people, likes, matches, messages; 13: /api/dating (dating profiles); 12: the spec has figure and hair 'longwavy'; 11: /api/talking (the talking photo); 10: side photo, and the measurements carry features; 9: speech carries mouth_open and mouth_width; 8: the measurements carry glasses; 7: measurements.hair carries comb and contrast; 6: the measurements carry lips and ears; 5: spec has hair 'photo' and the measurements carry hair; 4: spec has hair 'cropped'; 3: spec has hair 'swept' and facial hair 'stubble'; 2: the measurements may carry face_oval

/** { ok: true } when the health answer matches this page, otherwise { ok: false, message } with what to do. */
export function checkSchema(health, expected = EXPECTED_API_SCHEMA) {
  const got = health?.schema;
  if (got === expected) return { ok: true };
  const seen = Number.isInteger(got) ? `API version ${got}` : 'no API version (it is older than that)';
  const which = Number.isInteger(got) && got > expected ? 'newer' : 'older';
  return {
    ok: false,
    message: which === 'older'
      ? `The backend is out of date: it reports ${seen}, this page needs version ${expected}. Stop the backend and start it again `
        + '(in the backend folder: .\\.venv\\Scripts\\python -m uvicorn app.main:app --reload --port 8000). Until then saving changes or building from a photo may fail.'
      : `The page is out of date: the backend reports ${seen}, this page expects version ${expected}. Reload the page (Ctrl+F5) or restart the frontend (npm run dev).`,
  };
}
