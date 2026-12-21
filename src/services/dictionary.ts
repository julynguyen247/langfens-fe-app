import { apisDictionary } from "../utils/api.customize";
import { isSpeechSynthesisSupported, speakWord } from "../lib/speech";

let activeDictAudio: HTMLAudioElement | null = null;

export const NO_AUDIO_VOICE_MESSAGE =
  "Audio unavailable: no recording for this word and your browser has no speech voices installed.";

function hasBrowserSpeechVoices(): boolean {
  if (!isSpeechSynthesisSupported()) return false;
  try {
    return typeof window.speechSynthesis.getVoices === "function"
      ? window.speechSynthesis.getVoices().length > 0
      : false;
  } catch {
    return false;
  }
}

export type PronunciationPlayResult = {
  available: boolean;
  message?: string;
};

export function playDictionaryPronunciation(
  word: string,
  mp3Url?: string | null,
  region: "UK" | "US" = "UK",
  onUnavailable?: (message: string) => void
): PronunciationPlayResult {
  if (typeof window === "undefined") return { available: false };
  if (activeDictAudio) {
    try {
      activeDictAudio.pause();
      activeDictAudio.currentTime = 0;
    } catch {
      // ignore pause errors
    }
    activeDictAudio = null;
  }

  const fallbackSpeakOrNotify = (): PronunciationPlayResult => {
    if (hasBrowserSpeechVoices()) {
      speakWord(word, region);
      return { available: true };
    }
    onUnavailable?.(NO_AUDIO_VOICE_MESSAGE);
    return { available: false, message: NO_AUDIO_VOICE_MESSAGE };
  };

  const trimmedUrl = mp3Url?.trim();
  if (trimmedUrl) {
    try {
      const audio = new Audio(trimmedUrl);
      activeDictAudio = audio;
      audio.onended = () => {
        if (activeDictAudio === audio) activeDictAudio = null;
      };
      audio.onerror = () => {
        if (activeDictAudio === audio) activeDictAudio = null;
        fallbackSpeakOrNotify();
      };
      void audio.play().catch(() => {
        if (activeDictAudio === audio) activeDictAudio = null;
        fallbackSpeakOrNotify();
      });
      return { available: true };
    } catch {
      // Fall through to SpeechSynthesis fallback
    }
  }
  return fallbackSpeakOrNotify();
}

function unwrapDictionaryPayload(raw: any): any {
  if (raw && typeof raw === "object" && "isSuccess" in raw && "data" in raw) {
    return raw.data;
  }
  return raw?.data ?? raw;
}

export async function suggestDictionary(word: string, pos?: string) {
  const res = await apisDictionary.get("/dictionary/suggest", {
    params: {
      word,
      pos,
    },
  });
  return unwrapDictionaryPayload(res.data);
}

export async function getDictionaryDetails(id: number) {
  const res = await apisDictionary.get(`/dictionary/details/${id}`);
  return unwrapDictionaryPayload(res.data);
}

export async function lookupDictionary(word: string) {
  const res = await apisDictionary.get("/dictionary/lookup", {
    params: { word },
  });
  const payload = unwrapDictionaryPayload(res.data);
  return payload;
}
