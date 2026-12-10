import type { AnswerLanguage } from '../types';

export interface SpeechVoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

/**
 * Returns the Web Speech / TTS BCP-47 locale for Indian students:
 * hi-IN for Hindi and Hinglish, en-IN for English.
 */
export function getSpeechLangCode(language: AnswerLanguage): 'hi-IN' | 'en-IN' {
  return language === 'English' ? 'en-IN' : 'hi-IN';
}

/**
 * Removes markdown, bullet symbols, code blocks, and raw LaTeX delimiters so
 * Text-to-Speech sounds completely natural like a human tutor.
 */
export function cleanForSpeech(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/[*_~#>]/g, '')
    .replace(/\$\$([\s\S]+?)\$\$/g, '$1')
    .replace(/\$([^$\n]+?)\$/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits spoken text into safe sentence-aligned chunks (handling English punctuation
 * and Devanagari Purn Viram `।`) so Android Chrome SpeechSynthesis never cuts off
 * long answers mid-sentence.
 */
export function splitIntoSpeechChunks(text: string, maxLen = 160): string[] {
  const cleaned = cleanForSpeech(text);
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  // Split preserving sentence terminators including Hindi Purn Viram `।`
  const rawSentences = cleaned
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const pushOversized = (sentence: string) => {
    const clauses = sentence.split(/(?<=[,;:])\s+/);
    let buf = '';
    for (const clause of clauses) {
      if (clause.length > maxLen) {
        if (buf) {
          chunks.push(buf.trim());
          buf = '';
        }
        const words = clause.split(/\s+/);
        let wordBuf = '';
        for (const w of words) {
          const next = wordBuf ? `${wordBuf} ${w}` : w;
          if (next.length > maxLen && wordBuf) {
            chunks.push(wordBuf.trim());
            wordBuf = w;
          } else {
            wordBuf = next;
          }
        }
        if (wordBuf) chunks.push(wordBuf.trim());
      } else {
        const next = buf ? `${buf} ${clause}` : clause;
        if (next.length > maxLen && buf) {
          chunks.push(buf.trim());
          buf = clause;
        } else {
          buf = next;
        }
      }
    }
    if (buf) chunks.push(buf.trim());
  };

  for (const sentence of rawSentences) {
    if (sentence.length > maxLen) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      pushOversized(sentence);
      continue;
    }

    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length > maxLen && current) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = candidate;
    }
  }

  if (current) chunks.push(current.trim());
  return chunks;
}

/**
 * Selects the clearest Indian voice (hi-IN or en-IN) from SpeechSynthesis voices.
 */
export function pickBestIndianVoice<T extends SpeechVoiceLike>(
  voices: T[],
  langCode: 'hi-IN' | 'en-IN'
): T | null {
  if (!voices || voices.length === 0) return null;

  const targetLower = langCode.toLowerCase();
  const shortPrefix = targetLower.split('-')[0];

  const exactMatches = voices.filter((v) => v.lang.toLowerCase().replace('_', '-') === targetLower);
  if (exactMatches.length > 0) {
    const preferred =
      exactMatches.find((v) => /google|natural|neural|heera|swara|neerja|kalpana|ravi/i.test(v.name)) ||
      exactMatches[0];
    return preferred;
  }

  const prefixMatches = voices.filter((v) => v.lang.toLowerCase().startsWith(`${shortPrefix}-`) || v.lang.toLowerCase() === shortPrefix);
  if (prefixMatches.length > 0) {
    return (
      prefixMatches.find((v) => /india|hindi|google|natural/i.test(v.name)) ||
      prefixMatches[0]
    );
  }

  return voices.find((v) => v.default) || voices[0] || null;
}

/**
 * Classifies microphone permission / iframe errors into a clear, student-friendly message.
 */
export function classifyMicError(
  errorNameOrMessage: string,
  inIframe: boolean
): { blocked: boolean; inIframe: boolean; message: string } {
  const lower = (errorNameOrMessage || '').toLowerCase();
  const isPermissionBlocked =
    lower.includes('notallowed') ||
    lower.includes('not-allowed') ||
    lower.includes('permission') ||
    lower.includes('denied') ||
    lower.includes('securityerror') ||
    lower.includes('audio-capture');

  if (isPermissionBlocked && inIframe) {
    return {
      blocked: true,
      inIframe: true,
      message:
        'Microphone access is restricted inside this preview window. Open Student AI in a full browser tab and allow microphone permission to talk hands-free.',
    };
  }

  if (isPermissionBlocked) {
    return {
      blocked: true,
      inIframe: false,
      message:
        'Microphone permission is blocked. Tap the lock icon in your browser address bar, allow Microphone access, and tap Start Live Call again.',
    };
  }

  if (lower.includes('notfound') || lower.includes('devicenotfound')) {
    return {
      blocked: true,
      inIframe,
      message:
        'No microphone was detected on this device. Connect a mic or headset, or use the quick text box below to hear your AI Teacher reply aloud.',
    };
  }

  return {
    blocked: false,
    inIframe,
    message:
      'Could not start the microphone right now. Please check your device mic settings or open Student AI in a full browser tab.',
  };
}

/**
 * Encodes Float32 mono audio (-1..1) at 16kHz into base64 16-bit PCM little-endian.
 */
export function float32ToBase64Pcm16(float32: Float32Array): string {
  const buf = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Decodes base64 16-bit PCM little-endian audio (24kHz) into Float32Array<ArrayBuffer>.
 */
export function base64Pcm24ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const samples = new Float32Array(Math.floor(bytes.byteLength / 2));
  for (let i = 0; i < samples.length; i++) {
    samples[i] = view.getInt16(i * 2, true) / 32768;
  }
  return samples;
}

/**
 * Computes a normalized 0..1 audio energy level for smooth orb/waveform animation.
 */
export function computeAudioLevel(samples: Float32Array): number {
  if (!samples || samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSq += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSq / samples.length);
  return Math.min(1, rms * 3.8);
}
