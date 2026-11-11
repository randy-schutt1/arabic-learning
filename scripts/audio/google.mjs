// Google Cloud Text-to-Speech over REST. The key goes in a request header, never in a URL,
// and nothing here prints it: errors carry the status and Google's message only.

const API = 'https://texttospeech.googleapis.com/v1';

async function call(key, path, init = {}) {
  const res = await fetch(`${API}${path}`, { ...init, headers: { 'X-Goog-Api-Key': key, 'Content-Type': 'application/json; charset=utf-8', ...(init.headers ?? {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`Google TTS ${res.status}: ${body?.error?.message ?? res.statusText}`);
    err.status = res.status;
    throw err;
  }
  return body;
}

/** A Google voice's tier, from its name: ar-XA-Chirp3-HD-Charon → "Chirp3-HD". */
export const tierOf = (name) => (/^[a-z]{2}-[A-Z]{2}-(.+)-[^-]+$/.exec(name)?.[1] ?? 'unknown');

export function googleProvider(key) {
  return {
    name: 'google',
    async listVoices(languageCode = 'ar-XA') {
      const { voices = [] } = await call(key, `/voices?languageCode=${encodeURIComponent(languageCode)}`);
      return voices
        .filter((v) => v.languageCodes?.some((c) => c.toLowerCase().startsWith('ar')))
        .map((v) => ({ provider: 'google', name: v.name, languageCode: v.languageCodes.find((c) => c.toLowerCase().startsWith('ar')), gender: v.ssmlGender, tier: tierOf(v.name) }));
    },
    /** MP3 bytes for the text. Some voices don't take a speaking rate; then it is asked again without one. */
    async synthesize({ text, voice }) {
      const body = (withRate) => ({
        input: { text },
        voice: { languageCode: voice.languageCode, name: voice.name },
        audioConfig: { audioEncoding: 'MP3', ...(withRate && voice.speakingRate ? { speakingRate: voice.speakingRate } : {}) },
      });
      let out;
      try {
        out = await call(key, '/text:synthesize', { method: 'POST', body: JSON.stringify(body(true)) });
      } catch (e) {
        if (e.status !== 400 || !voice.speakingRate || !/rate/i.test(e.message)) throw e;
        out = await call(key, '/text:synthesize', { method: 'POST', body: JSON.stringify(body(false)) });
      }
      return Buffer.from(out.audioContent, 'base64');
    },
  };
}

/**
 * The voices to compare: the provider's best two tiers, a man's and a woman's voice in the best,
 * then a man's voice in the next. The same list always gives the same choice.
 */
export function pickSampleVoices(voices, count = 3) {
  const order = ['Chirp3-HD', 'Neural2', 'Wavenet', 'Standard'];
  const rank = (v) => (order.indexOf(v.tier) + 1 || order.length + 1);
  const sorted = [...voices].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const tiers = [...new Set(sorted.map((v) => v.tier))];
  const firstOf = (tier, gender) => sorted.find((v) => v.tier === tier && (!gender || v.gender === gender));
  const picks = [firstOf(tiers[0], 'MALE'), firstOf(tiers[0], 'FEMALE'), tiers[1] ? firstOf(tiers[1], 'MALE') ?? firstOf(tiers[1]) : undefined];
  const chosen = [...new Set(picks.filter(Boolean))];
  for (const v of sorted) if (chosen.length < count && !chosen.includes(v)) chosen.push(v);
  return chosen.slice(0, count);
}
