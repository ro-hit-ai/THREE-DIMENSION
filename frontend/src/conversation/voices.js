// Which voice each of the two speaks with. Pure, for tests.

/** The voice each one starts with: a male voice for him and a female one for her, else the first one not taken. */
export function defaultVoices(voices, kept = {}) {
  const has = (id) => voices.some((v) => v.id === id), of = (g) => voices.find((v) => v.gender?.toLowerCase() === g)?.id;
  const male = has(kept.male) ? kept.male : of('male') ?? voices[0]?.id ?? null;
  const female = has(kept.female) ? kept.female : of('female') ?? voices.find((v) => v.id !== male)?.id ?? male;
  return { male, female, noFemale: !voices.some((v) => v.gender?.toLowerCase() === 'female'), noMale: !voices.some((v) => v.gender?.toLowerCase() === 'male') };
}
