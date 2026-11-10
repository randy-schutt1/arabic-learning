// Device-voice playback for Arabic (interim until M6 adds generated and recorded audio files).
// Rules from the 99 Names app: Arabic is never spoken by a voice of another language; with
// no Arabic voice there is no playback, and the UI says so. Qur'anic text is never spoken
// by a device voice (FR-051); the player never passes it here.

let cached: SpeechSynthesisVoice | null | undefined;

function voices(): SpeechSynthesisVoice[] {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis.getVoices() : [];
}

/** The device's Arabic voice: on-device before network voices, Saudi before other regions, so the choice is stable. */
export function pickArabicVoice(list: SpeechSynthesisVoice[] = voices()): SpeechSynthesisVoice | null {
  const arabic = list.filter((v) => v.lang?.toLowerCase().startsWith('ar'));
  arabic.sort((a, b) => Number(b.localService) - Number(a.localService) || Number(b.lang === 'ar-SA') - Number(a.lang === 'ar-SA') || a.name.localeCompare(b.name));
  return arabic[0] ?? null;
}

/** Resolves once the browser has listed its voices (some list them late). */
export function arabicVoice(): Promise<SpeechSynthesisVoice | null> {
  if (cached !== undefined) return Promise.resolve(cached);
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve((cached = null));
  return new Promise((resolve) => {
    const done = () => resolve((cached = pickArabicVoice()));
    if (voices().length) return done();
    window.speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1200);
  });
}

export function speakArabic(text: string, voice: SpeechSynthesisVoice, rate = 1): void {
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = 0.9 * rate;
  window.speechSynthesis.speak(u);
}
