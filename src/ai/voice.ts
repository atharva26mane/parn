// Voice input for Talk to AI (Daily Log Next lib/native/speech.ts): the phone's own speech recognition, through
// expo-speech-recognition. The words are typed into the box as you speak; nothing is sent until you tap Send.
// The microphone is used only while listening, and Android asks for it the first time.
export type VoiceOutcome = 'started' | 'unavailable' | 'denied' | 'failed';

/** The speech language for the app's language. */
export const voiceLang = (lang: string) => (lang.startsWith('hi') ? 'hi-IN' : lang.startsWith('mr') ? 'mr-IN' : 'en-IN');

/** What the box shows: what was there before listening, then the words heard so far. */
export const joinVoice = (base: string, heard: string) => [base.trim(), heard.trim()].filter(Boolean).join(' ');

export type VoiceHandlers = { onText: (heard: string) => void; onEnd: () => void; onError: (code: string) => void };

type Sub = { remove: () => void };
type Module = {
  isRecognitionAvailable: () => boolean;
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  start: (o: { lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number }) => void;
  stop: () => void;
  abort: () => void;
  addListener: (event: string, fn: (e: never) => void) => Sub;
};

async function speech(): Promise<Module | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('expo-speech-recognition') as { ExpoSpeechRecognitionModule: unknown }).ExpoSpeechRecognitionModule as Module;
  } catch {
    return null;
  }
}

let subs: Sub[] = [];
const clear = () => {
  subs.forEach((s) => s.remove());
  subs = [];
};

export async function startVoice(lang: string, h: VoiceHandlers, load: () => Promise<Module | null> = speech): Promise<VoiceOutcome> {
  const m = await load();
  if (!m) return 'unavailable';
  try {
    if (!m.isRecognitionAvailable()) return 'unavailable';
    const p = await m.requestPermissionsAsync();
    if (!p.granted) return 'denied';
    clear();
    subs.push(m.addListener('result', (e: { results?: { transcript?: string }[] }) => h.onText(e.results?.[0]?.transcript ?? '')));
    subs.push(m.addListener('end', () => { clear(); h.onEnd(); }));
    subs.push(m.addListener('error', (e: { error?: string }) => h.onError(e.error ?? 'unknown')));
    m.start({ lang: voiceLang(lang), interimResults: true, continuous: false, maxAlternatives: 1 });
    return 'started';
  } catch {
    clear();
    return 'failed';
  }
}

export async function stopVoice(load: () => Promise<Module | null> = speech): Promise<void> {
  const m = await load();
  try {
    m?.stop();
  } catch {
    /* already stopped */
  }
}
