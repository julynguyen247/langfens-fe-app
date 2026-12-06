import toWav from "audiobuffer-to-wav";

export const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MiB
export const TARGET_SAMPLE_RATE = 16_000;

export class AudioValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AudioValidationError";
  }
}

export function validateAudioBlob(
  blob: Blob,
  maxBytes: number = MAX_AUDIO_BYTES
): void {
  if (!blob || blob.size <= 0) {
    throw new AudioValidationError(
      "Recording is empty. Please record at least 0.5 seconds of audio."
    );
  }
  if (blob.size > maxBytes) {
    const sizeMb = (blob.size / (1024 * 1024)).toFixed(1);
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    throw new AudioValidationError(
      `Recording is ${sizeMb} MiB, exceeding the ${limitMb} MiB limit. Please record a shorter clip.`
    );
  }
}

async function resampleTo16kMono(audioBuffer: AudioBuffer): Promise<AudioBuffer> {
  if (
    audioBuffer.numberOfChannels === 1 &&
    audioBuffer.sampleRate === TARGET_SAMPLE_RATE
  ) {
    return audioBuffer;
  }

  const OfflineCtx =
    typeof window !== "undefined"
      ? window.OfflineAudioContext ||
        (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext
      : undefined;

  if (!OfflineCtx) {
    // ponytail: fallback to original AudioBuffer if OfflineAudioContext is unavailable (e.g. test DOM)
    return audioBuffer;
  }

  const targetLength = Math.max(
    1,
    Math.ceil(audioBuffer.duration * TARGET_SAMPLE_RATE)
  );
  const offline = new OfflineCtx(1, targetLength, TARGET_SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offline.destination);
  source.start(0);
  return await offline.startRendering();
}

/**
 * Decode a recorded mediaBlobUrl and encode it as a lean 16kHz mono WAV file (<= 25 MiB).
 * Validates non-empty, decodable audio before returning.
 */
export async function webmToWavFile(mediaBlobUrl: string): Promise<File> {
  const res = await fetch(mediaBlobUrl);
  if (!res.ok) {
    throw new AudioValidationError(
      "Could not read the recorded audio. Please record again."
    );
  }
  const webmBlob = await res.blob();
  validateAudioBlob(webmBlob);

  const arrayBuffer = await webmBlob.arrayBuffer();
  if (arrayBuffer.byteLength === 0) {
    throw new AudioValidationError("Recorded audio buffer is empty.");
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    throw new AudioValidationError(
      "Web Audio API is not supported in this browser."
    );
  }

  const audioCtx = new AudioCtx();
  try {
    let audioBuffer: AudioBuffer;
    try {
      audioBuffer = await new Promise<AudioBuffer>((resolve, reject) => {
        audioCtx.decodeAudioData(
          arrayBuffer.slice(0),
          (buf: AudioBuffer) => resolve(buf),
          (err: DOMException) => reject(err)
        );
      });
    } catch {
      throw new AudioValidationError(
        "Audio recording appears corrupted or unsupported. Please try recording again."
      );
    }

    if (!audioBuffer || audioBuffer.length === 0 || audioBuffer.duration <= 0) {
      throw new AudioValidationError(
        "Recorded audio has zero duration. Please speak into your microphone."
      );
    }

    const mono16k = await resampleTo16kMono(audioBuffer);
    const wavArrayBuffer = toWav(mono16k);
    const wavBlob = new Blob([wavArrayBuffer], { type: "audio/wav" });

    // WAV header is 44 bytes; require actual PCM frames beyond header
    if (wavBlob.size <= 44) {
      throw new AudioValidationError(
        "Encoded WAV audio is empty. Please record again."
      );
    }
    validateAudioBlob(wavBlob);

    return new File([wavBlob], `speaking-${Date.now()}.wav`, {
      type: "audio/wav",
    });
  } finally {
    await audioCtx.close().catch(() => {});
  }
}

/**
 * Convert Float32 [-1, 1] samples (optionally downsampling from inputSampleRate to 16kHz)
 * into little-endian PCM16 Int16Array for /ws/assistant/voice streaming.
 */
export function float32ToPcm16(
  input: Float32Array,
  inputSampleRate: number = TARGET_SAMPLE_RATE,
  targetSampleRate: number = TARGET_SAMPLE_RATE
): Int16Array {
  let samples = input;
  if (inputSampleRate !== targetSampleRate && inputSampleRate > 0) {
    const ratio = inputSampleRate / targetSampleRate;
    const newLength = Math.max(1, Math.round(input.length / ratio));
    const downsampled = new Float32Array(newLength);
    for (let i = 0; i < newLength; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(input.length, Math.floor((i + 1) * ratio));
      let sum = 0;
      let count = 0;
      for (let j = start; j < end; j++) {
        sum += input[j];
        count++;
      }
      downsampled[i] = count > 0 ? sum / count : input[Math.min(start, input.length - 1)] ?? 0;
    }
    samples = downsampled;
  }

  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    pcm[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
  }
  return pcm;
}
