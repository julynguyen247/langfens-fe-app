// =============================================
// AUDIO HELPER (Web Speech API + Explicit Fallback)
// =============================================

export type SpeechRegion = "UK" | "US" | "AU" | "uk" | "us" | "au";

const REGION_LANG_MAP: Record<string, string> = {
  UK: "en-GB",
  US: "en-US",
  AU: "en-AU",
};

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.speechSynthesis !== "undefined" &&
    typeof window.SpeechSynthesisUtterance !== "undefined"
  );
}

export function stopSpeech(): void {
  if (typeof window !== "undefined" && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore browser speechSynthesis cancel errors
    }
  }
}

export function speakWord(word: string, region: "UK" | "US" = "UK") {
  if (!isSpeechSynthesisSupported()) return;

  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = REGION_LANG_MAP[region] ?? "en-US";
  utterance.rate = 0.9;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

export type SpeakModelResult = {
  supported: boolean;
  playing: boolean;
  fallbackText?: string;
};

export function speakPronunciationModel(
  text: string,
  options?: {
    accent?: SpeechRegion;
    rate?: 1.0 | 0.75 | number;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): SpeakModelResult {
  const cleanText = (text || "").trim();
  if (!cleanText) {
    return { supported: isSpeechSynthesisSupported(), playing: false };
  }

  if (!isSpeechSynthesisSupported()) {
    options?.onError?.();
    return {
      supported: false,
      playing: false,
      fallbackText: cleanText,
    };
  }

  try {
    const utterance = new SpeechSynthesisUtterance(cleanText);
    const key = (options?.accent ?? "US").toUpperCase();
    utterance.lang = REGION_LANG_MAP[key] ?? "en-US";
    utterance.rate = options?.rate ?? 1.0;

    if (options?.onStart) utterance.onstart = options.onStart;
    if (options?.onEnd) utterance.onend = options.onEnd;
    if (options?.onError) utterance.onerror = options.onError;

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    return { supported: true, playing: true };
  } catch {
    options?.onError?.();
    return {
      supported: false,
      playing: false,
      fallbackText: cleanText,
    };
  }
}
