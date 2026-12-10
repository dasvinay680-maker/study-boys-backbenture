import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Captions,
  CaptionsOff,
  ExternalLink,
  Hand,
  Keyboard,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Send,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import type { AnswerLanguage } from '../types';
import {
  base64Pcm24ToFloat32,
  classifyMicError,
  cleanForSpeech,
  computeAudioLevel,
  float32ToBase64Pcm16,
  getSpeechLangCode,
  pickBestIndianVoice,
  splitIntoSpeechChunks,
} from '../utils/voiceHelpers';

type VoicePhase = 'ready' | 'connecting' | 'listening' | 'thinking' | 'speaking';
type VoiceEngineMode = 'idle' | 'gemini-live' | 'hands-free-loop';

interface CaptionTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

const LANGUAGE_CYCLE: AnswerLanguage[] = ['English', 'Hinglish', 'Hindi'];

const LANGUAGE_LABELS: Record<AnswerLanguage, string> = {
  English: 'English',
  Hinglish: 'Hinglish',
  Hindi: 'हिंदी',
};

const SILENCE_AUTO_SEND_MS = 1500;
const LIVE_CONNECT_TIMEOUT_MS = 5500;

function isInsideIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export const VoiceTeacherModule: React.FC<{
  onBack: () => void;
  onOpenQuickSwitcher: () => void;
}> = ({ onBack, onOpenQuickSwitcher }) => {
  const { state, updateProfile, logActivity } = useStudent();

  // UI state
  const [phase, setPhase] = useState<VoicePhase>('ready');
  const [isMuted, setIsMuted] = useState(false);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [audioLevel, setAudioLevel] = useState(0);
  const [liveUserCaption, setLiveUserCaption] = useState('');
  const [liveAssistantCaption, setLiveAssistantCaption] = useState('');
  const [turns, setTurns] = useState<CaptionTurn[]>([]);
  const [micNotice, setMicNotice] = useState<{ blocked: boolean; inIframe: boolean; message: string } | null>(null);
  const [textDrawerOpen, setTextDrawerOpen] = useState(false);
  const [typedQuestion, setTypedQuestion] = useState('');

  // Refs to avoid stale closures inside audio/WebSocket/SpeechRecognition callbacks
  const sessionActiveRef = useRef(false);
  const phaseRef = useRef<VoicePhase>('ready');
  const engineModeRef = useRef<VoiceEngineMode>('idle');
  const mutedRef = useRef(false);
  const profileRef = useRef(state.profile);
  const turnsRef = useRef<CaptionTurn[]>([]);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const speechGenRef = useRef(0);

  // Live WebSocket + Web Audio refs
  const wsRef = useRef<WebSocket | null>(null);
  const liveReadyTimeoutRef = useRef<number | null>(null);
  const liveReadyRef = useRef(false);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const activeOutputSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef(0);
  const liveOutputSpeakingTimerRef = useRef<number | null>(null);
  const liveInBufferRef = useRef('');
  const liveOutBufferRef = useRef('');

  // Fallback Continuous Hands-Free Loop refs
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const capturedTranscriptRef = useRef('');
  const isSubmittingFallbackRef = useRef(false);
  const abortFetchRef = useRef<AbortController | null>(null);

  const captionsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    profileRef.current = state.profile;
    // Live context update if student changes Class or Language mid-call
    if (
      sessionActiveRef.current &&
      engineModeRef.current === 'gemini-live' &&
      wsRef.current?.readyState === WebSocket.OPEN
    ) {
      wsRef.current.send(
        JSON.stringify({
          updateContext: {
            studentClass: state.profile.studentClass,
            board: state.profile.board,
            language: state.profile.answerLanguage,
          },
        })
      );
    }
  }, [state.profile]);

  useEffect(() => {
    turnsRef.current = turns;
    captionsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, liveUserCaption, liveAssistantCaption]);

  // Preload SpeechSynthesis voices cleanly (required on Android Chrome)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list && list.length > 0) {
        voicesRef.current = list;
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, []);

  const setPhaseSafe = useCallback((next: VoicePhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const stopLiveAudioPlayback = useCallback(() => {
    if (liveOutputSpeakingTimerRef.current) {
      window.clearTimeout(liveOutputSpeakingTimerRef.current);
      liveOutputSpeakingTimerRef.current = null;
    }
    for (const src of activeOutputSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Already stopped
      }
    }
    activeOutputSourcesRef.current.clear();
    if (outputAudioCtxRef.current) {
      nextStartTimeRef.current = outputAudioCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const stopSpeechSynthesis = useCallback(() => {
    speechGenRef.current += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser quirks
      }
    }
  }, []);

  const stopFallbackRecognition = useCallback(() => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  const releaseMicAndAudioNodes = useCallback(() => {
    try {
      processorRef.current?.disconnect();
    } catch {
      // Ignore
    }
    processorRef.current = null;

    try {
      sourceNodeRef.current?.disconnect();
    } catch {
      // Ignore
    }
    sourceNodeRef.current = null;

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      });
      mediaStreamRef.current = null;
    }
  }, []);

  const closeAudioContexts = useCallback(() => {
    if (inputAudioCtxRef.current) {
      try {
        inputAudioCtxRef.current.close();
      } catch {
        // Ignore
      }
      inputAudioCtxRef.current = null;
    }
    if (outputAudioCtxRef.current) {
      try {
        outputAudioCtxRef.current.close();
      } catch {
        // Ignore
      }
      outputAudioCtxRef.current = null;
    }
  }, []);

  const closeLiveWebSocket = useCallback(() => {
    if (liveReadyTimeoutRef.current) {
      window.clearTimeout(liveReadyTimeoutRef.current);
      liveReadyTimeoutRef.current = null;
    }
    liveReadyRef.current = false;
    if (wsRef.current) {
      try {
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
  }, []);

  /**
   * Complete deterministic cleanup of every mic track, AudioContext,
   * WebSocket, SpeechRecognition, timer, and TTS utterance.
   */
  const cleanupEverything = useCallback(() => {
    sessionActiveRef.current = false;
    isSubmittingFallbackRef.current = false;
    abortFetchRef.current?.abort();
    abortFetchRef.current = null;

    stopFallbackRecognition();
    stopSpeechSynthesis();
    stopLiveAudioPlayback();
    closeLiveWebSocket();
    releaseMicAndAudioNodes();
    closeAudioContexts();

    engineModeRef.current = 'idle';
    setPhaseSafe('ready');
    setAudioLevel(0);
    setLiveUserCaption('');
    setLiveAssistantCaption('');
    setIsMuted(false);
    mutedRef.current = false;
  }, [
    closeAudioContexts,
    closeLiveWebSocket,
    releaseMicAndAudioNodes,
    setPhaseSafe,
    stopFallbackRecognition,
    stopLiveAudioPlayback,
    stopSpeechSynthesis,
  ]);

  // Guaranteed cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupEverything();
    };
  }, [cleanupEverything]);

  // =========================================================================
  // ENGINE 2: SEAMLESS CONTINUOUS HANDS-FREE VOICE LOOP (Android-proof!)
  // =========================================================================

  const startFallbackListeningRef = useRef<() => void>(() => {});

  const speakChunkedNaturalResponse = useCallback(
    (rawText: string, restartListeningAfter: boolean) => {
      const cleaned = cleanForSpeech(rawText);
      if (!cleaned) {
        if (restartListeningAfter && sessionActiveRef.current && !mutedRef.current) {
          startFallbackListeningRef.current();
        }
        return;
      }

      stopSpeechSynthesis();
      const myGen = speechGenRef.current;
      const chunks = splitIntoSpeechChunks(cleaned, 155);

      if (typeof window === 'undefined' || !('speechSynthesis' in window) || chunks.length === 0) {
        if (restartListeningAfter && sessionActiveRef.current && !mutedRef.current) {
          startFallbackListeningRef.current();
        } else if (!sessionActiveRef.current) {
          setPhaseSafe('ready');
        }
        return;
      }

      // Pause mic while AI speaks so there is NEVER an echo/feedback loop
      stopFallbackRecognition();
      setPhaseSafe('speaking');

      const langCode = getSpeechLangCode(profileRef.current.answerLanguage);
      const voices =
        voicesRef.current.length > 0 ? voicesRef.current : window.speechSynthesis.getVoices();
      const bestVoice = pickBestIndianVoice(voices, langCode);

      let index = 0;

      const speakNextChunk = () => {
        if (myGen !== speechGenRef.current) return;
        if (index >= chunks.length) {
          setAudioLevel(0);
          if (restartListeningAfter && sessionActiveRef.current) {
            if (mutedRef.current) {
              setPhaseSafe('listening');
            } else {
              // Automatically resume listening the instant AI finishes speaking!
              window.setTimeout(() => {
                if (myGen === speechGenRef.current && sessionActiveRef.current && !mutedRef.current) {
                  startFallbackListeningRef.current();
                }
              }, 220);
            }
          } else if (!sessionActiveRef.current) {
            setPhaseSafe('ready');
          }
          return;
        }

        const chunkText = chunks[index];
        index += 1;

        const utt = new SpeechSynthesisUtterance(chunkText);
        utt.lang = langCode;
        if (bestVoice) {
          utt.voice = bestVoice;
        }
        utt.rate = 0.98;
        utt.pitch = 1.0;

        utt.onstart = () => {
          if (myGen !== speechGenRef.current) return;
          setPhaseSafe('speaking');
          setAudioLevel(0.65);
        };

        utt.onend = () => {
          if (myGen !== speechGenRef.current) return;
          speakNextChunk();
        };

        utt.onerror = () => {
          if (myGen !== speechGenRef.current) return;
          speakNextChunk();
        };

        try {
          window.speechSynthesis.speak(utt);
        } catch {
          speakNextChunk();
        }
      };

      speakNextChunk();
    },
    [setPhaseSafe, stopFallbackRecognition, stopSpeechSynthesis]
  );

  const sendFallbackQuestion = useCallback(
    async (transcriptText: string, restartLoopAfter: boolean) => {
      const cleanQuestion = transcriptText.trim();
      if (!cleanQuestion || isSubmittingFallbackRef.current) return;

      isSubmittingFallbackRef.current = true;
      stopFallbackRecognition();
      setLiveUserCaption(cleanQuestion);
      setLiveAssistantCaption('');
      setPhaseSafe('thinking');
      setAudioLevel(0.25);

      const userTurn: CaptionTurn = {
        id: `u_${Date.now()}`,
        role: 'user',
        text: cleanQuestion,
      };
      const historySnapshot = [...turnsRef.current];
      setTurns((prev) => [...prev, userTurn]);

      try {
        abortFetchRef.current?.abort();
        const controller = new AbortController();
        abortFetchRef.current = controller;

        const res = await fetch('/api/voice-teacher', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            transcript: cleanQuestion,
            studentClass: profileRef.current.studentClass,
            board: profileRef.current.board,
            language: profileRef.current.answerLanguage,
            history: historySnapshot.slice(-8).map((t) => ({ role: t.role, text: t.text })),
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Voice Teacher could not respond right now.');
        }

        const spoken = cleanForSpeech(data.spokenText || data.reply || '');
        const botTurn: CaptionTurn = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: spoken,
        };
        setTurns((prev) => [...prev, botTurn]);
        setLiveAssistantCaption(spoken);
        logActivity('Voice Teacher', 'Live Voice', cleanQuestion.slice(0, 100));

        isSubmittingFallbackRef.current = false;
        speakChunkedNaturalResponse(spoken, restartLoopAfter);
      } catch (err) {
        isSubmittingFallbackRef.current = false;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const friendly =
          'Sorry, I missed that for a moment. Please ask your question again!';
        setLiveAssistantCaption(friendly);
        speakChunkedNaturalResponse(friendly, restartLoopAfter);
      }
    },
    [logActivity, setPhaseSafe, speakChunkedNaturalResponse, stopFallbackRecognition]
  );

  const startFallbackListening = useCallback(() => {
    if (!sessionActiveRef.current) return;
    if (mutedRef.current) {
      setPhaseSafe('listening');
      setAudioLevel(0);
      return;
    }

    stopFallbackRecognition();
    capturedTranscriptRef.current = '';

    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => SpeechRecognitionLike;
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        }
      ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        }
      ).webkitSpeechRecognition;

    if (!SpeechRec) {
      setMicNotice({
        blocked: false,
        inIframe: isInsideIframe(),
        message:
          'Hands-free speech recognition is not supported on this browser. Type your question below and your AI Teacher will still reply aloud!',
      });
      setTextDrawerOpen(true);
      setPhaseSafe('listening');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = getSpeechLangCode(profileRef.current.answerLanguage);
      rec.interimResults = true;
      rec.continuous = true;

      let committedFinal = '';

      const scheduleAutoSend = (currentText: string) => {
        if (silenceTimerRef.current) {
          window.clearTimeout(silenceTimerRef.current);
        }
        const trimmed = currentText.trim();
        if (!trimmed) return;
        silenceTimerRef.current = window.setTimeout(() => {
          const toSend = capturedTranscriptRef.current.trim();
          if (toSend && sessionActiveRef.current && !isSubmittingFallbackRef.current) {
            capturedTranscriptRef.current = '';
            sendFallbackQuestion(toSend, true);
          }
        }, SILENCE_AUTO_SEND_MS);
      };

      rec.onresult = (event) => {
        if (!sessionActiveRef.current || mutedRef.current) return;
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          if (item.isFinal) {
            committedFinal = `${committedFinal} ${item[0].transcript}`.trim();
          } else {
            interim = `${interim} ${item[0].transcript}`.trim();
          }
        }
        const combined = `${committedFinal} ${interim}`.trim();
        capturedTranscriptRef.current = combined;
        setLiveUserCaption(combined);
        setAudioLevel(0.55);
        scheduleAutoSend(combined);
      };

      rec.onerror = (ev) => {
        if (!sessionActiveRef.current) return;
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed' || ev.error === 'audio-capture') {
          const info = classifyMicError(ev.error, isInsideIframe());
          setMicNotice(info);
          setTextDrawerOpen(true);
          cleanupEverything();
          return;
        }
        if (ev.error === 'no-speech' || ev.error === 'aborted') {
          return;
        }
      };

      rec.onend = () => {
        if (!sessionActiveRef.current || mutedRef.current) return;
        if (phaseRef.current === 'thinking' || phaseRef.current === 'speaking') return;
        const pending = capturedTranscriptRef.current.trim();
        if (pending && !isSubmittingFallbackRef.current) {
          capturedTranscriptRef.current = '';
          sendFallbackQuestion(pending, true);
          return;
        }
        // Keep hands-free loop alive continuously when Chrome auto-ends idle recognition
        window.setTimeout(() => {
          if (
            sessionActiveRef.current &&
            engineModeRef.current === 'hands-free-loop' &&
            !mutedRef.current &&
            phaseRef.current === 'listening'
          ) {
            startFallbackListeningRef.current();
          }
        }, 300);
      };

      recognitionRef.current = rec;
      setPhaseSafe('listening');
      setAudioLevel(0.18);
      rec.start();
    } catch {
      const info = classifyMicError('not-allowed', isInsideIframe());
      setMicNotice(info);
      setTextDrawerOpen(true);
      cleanupEverything();
    }
  }, [cleanupEverything, sendFallbackQuestion, setPhaseSafe, stopFallbackRecognition]);

  useEffect(() => {
    startFallbackListeningRef.current = startFallbackListening;
  }, [startFallbackListening]);

  const switchToSeamlessFallback = useCallback(() => {
    if (!sessionActiveRef.current) return;
    if (engineModeRef.current === 'hands-free-loop') return;

    // Quietly tear down Live WS & ScriptProcessor so SpeechRecognition owns the mic cleanly
    closeLiveWebSocket();
    stopLiveAudioPlayback();
    releaseMicAndAudioNodes();

    engineModeRef.current = 'hands-free-loop';
    setLiveAssistantCaption('');
    startFallbackListening();
  }, [
    closeLiveWebSocket,
    releaseMicAndAudioNodes,
    startFallbackListening,
    stopLiveAudioPlayback,
  ]);

  // =========================================================================
  // ENGINE 1: PRIMARY FREE-TIER GEMINI LIVE WEBSOCKET (16kHz -> 24kHz PCM)
  // =========================================================================

  const handleStartLiveCall = async () => {
    setMicNotice(null);
    setLiveUserCaption('');
    setLiveAssistantCaption('');
    liveInBufferRef.current = '';
    liveOutBufferRef.current = '';

    // 1. STRICT ANDROID CHROME RULE: Create & resume AudioContexts synchronously
    //    inside the user's tap gesture! Also unlock SpeechSynthesis inside the tap.
    const AudioCtxCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    try {
      if (AudioCtxCtor) {
        const inCtx = new AudioCtxCtor({ sampleRate: 16000 });
        const outCtx = new AudioCtxCtor({ sampleRate: 24000 });
        if (inCtx.state === 'suspended') {
          inCtx.resume().catch(() => {});
        }
        if (outCtx.state === 'suspended') {
          outCtx.resume().catch(() => {});
        }
        inputAudioCtxRef.current = inCtx;
        outputAudioCtxRef.current = outCtx;
        nextStartTimeRef.current = outCtx.currentTime;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Fallback loop will still run cleanly if Web Audio fails
    }

    // 2. Request microphone permission ONLY now (when student taps Start Live Call)
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const info = classifyMicError('not-allowed', isInsideIframe());
      setMicNotice(info);
      setTextDrawerOpen(true);
      closeAudioContexts();
      return;
    }

    setPhaseSafe('connecting');
    sessionActiveRef.current = true;
    mutedRef.current = false;
    setIsMuted(false);

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      mediaStreamRef.current = stream;
    } catch (err) {
      const errName = err instanceof Error ? `${err.name} ${err.message}` : String(err);
      const info = classifyMicError(errName, isInsideIframe());
      setMicNotice(info);
      setTextDrawerOpen(true);
      cleanupEverything();
      return;
    }

    if (!sessionActiveRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    // 3. Connect to free-tier Gemini Live API via server WebSocket bridge
    const wsProtocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const params = new URLSearchParams({
      studentClass: profileRef.current.studentClass,
      board: profileRef.current.board,
      language: profileRef.current.answerLanguage,
    });
    const wsUrl = `${wsProtocol}://${window.location.host}/ws/live-voice-teacher?${params.toString()}`;

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      engineModeRef.current = 'gemini-live';
      liveReadyRef.current = false;

      // Seamless fallback timeout if Live WS doesn't become ready quickly
      liveReadyTimeoutRef.current = window.setTimeout(() => {
        if (sessionActiveRef.current && !liveReadyRef.current) {
          switchToSeamlessFallback();
        }
      }, LIVE_CONNECT_TIMEOUT_MS);

      ws.onmessage = (event) => {
        if (!sessionActiveRef.current) return;
        try {
          const msg = JSON.parse(event.data);

          if (msg.ready) {
            liveReadyRef.current = true;
            if (liveReadyTimeoutRef.current) {
              window.clearTimeout(liveReadyTimeoutRef.current);
              liveReadyTimeoutRef.current = null;
            }
            setPhaseSafe('listening');

            // Wire 16kHz PCM mic stream into Live WebSocket
            const inCtx = inputAudioCtxRef.current;
            if (inCtx && mediaStreamRef.current) {
              if (inCtx.state === 'suspended') {
                inCtx.resume().catch(() => {});
              }
              const source = inCtx.createMediaStreamSource(mediaStreamRef.current);
              const processor = inCtx.createScriptProcessor(4096, 1, 1);
              sourceNodeRef.current = source;
              processorRef.current = processor;

              source.connect(processor);
              processor.connect(inCtx.destination);

              processor.onaudioprocess = (ev) => {
                if (!sessionActiveRef.current || engineModeRef.current !== 'gemini-live') return;
                if (mutedRef.current || ws.readyState !== WebSocket.OPEN) {
                  if (phaseRef.current === 'listening') setAudioLevel(0);
                  return;
                }
                const channel = ev.inputBuffer.getChannelData(0);
                const level = computeAudioLevel(channel);
                if (phaseRef.current === 'listening') {
                  setAudioLevel(level);
                }
                const pcmBase64 = float32ToBase64Pcm16(channel);
                ws.send(JSON.stringify({ audio: pcmBase64 }));
              };
            }
            return;
          }

          if (msg.inputTranscript) {
            liveInBufferRef.current = `${liveInBufferRef.current} ${msg.inputTranscript}`.trim();
            setLiveUserCaption(liveInBufferRef.current);
            if (phaseRef.current === 'listening') {
              setPhaseSafe('thinking');
            }
          }

          if (msg.outputTranscript) {
            liveOutBufferRef.current = `${liveOutBufferRef.current} ${msg.outputTranscript}`.trim();
            setLiveAssistantCaption(cleanForSpeech(liveOutBufferRef.current));
          }

          if (msg.audio && outputAudioCtxRef.current) {
            const outCtx = outputAudioCtxRef.current;
            if (outCtx.state === 'suspended') {
              outCtx.resume().catch(() => {});
            }
            const samples = base64Pcm24ToFloat32(msg.audio);
            if (samples.length > 0) {
              const buffer = outCtx.createBuffer(1, samples.length, 24000);
              buffer.copyToChannel(samples, 0);
              const src = outCtx.createBufferSource();
              src.buffer = buffer;
              src.connect(outCtx.destination);

              const now = outCtx.currentTime;
              const startAt = Math.max(now, nextStartTimeRef.current);
              src.start(startAt);
              nextStartTimeRef.current = startAt + buffer.duration;

              activeOutputSourcesRef.current.add(src);
              setPhaseSafe('speaking');
              setAudioLevel(Math.max(0.45, computeAudioLevel(samples)));

              src.onended = () => {
                activeOutputSourcesRef.current.delete(src);
                if (activeOutputSourcesRef.current.size === 0 && sessionActiveRef.current) {
                  if (liveOutputSpeakingTimerRef.current) {
                    window.clearTimeout(liveOutputSpeakingTimerRef.current);
                  }
                  liveOutputSpeakingTimerRef.current = window.setTimeout(() => {
                    if (
                      activeOutputSourcesRef.current.size === 0 &&
                      sessionActiveRef.current &&
                      engineModeRef.current === 'gemini-live'
                    ) {
                      setPhaseSafe('listening');
                      setAudioLevel(0.15);
                    }
                  }, 250);
                }
              };
            }
          }

          if (msg.interrupted) {
            stopLiveAudioPlayback();
            liveOutBufferRef.current = '';
            setPhaseSafe('listening');
          }

          if (msg.turnComplete) {
            const uText = liveInBufferRef.current.trim();
            const aText = cleanForSpeech(liveOutBufferRef.current);
            if (uText) {
              setTurns((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', text: uText }]);
              logActivity('Voice Teacher', 'Live Voice', uText.slice(0, 100));
            }
            if (aText) {
              setTurns((prev) => [...prev, { id: `a_${Date.now() + 1}`, role: 'assistant', text: aText }]);
            }
            liveInBufferRef.current = '';
            liveOutBufferRef.current = '';
          }

          if (msg.error) {
            // Silently switch to hands-free continuous fallback without scary errors
            switchToSeamlessFallback();
          }
        } catch {
          // Ignore non-JSON frame
        }
      };

      ws.onerror = () => {
        if (sessionActiveRef.current) {
          switchToSeamlessFallback();
        }
      };

      ws.onclose = () => {
        if (sessionActiveRef.current && engineModeRef.current === 'gemini-live') {
          switchToSeamlessFallback();
        }
      };
    } catch {
      switchToSeamlessFallback();
    }
  };

  // =========================================================================
  // INTERACTIVE CONTROLS (Mute, Instant Interrupt, Language Cycle, End Call)
  // =========================================================================

  const handleToggleMute = () => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setIsMuted(nextMuted);

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }

    if (engineModeRef.current === 'hands-free-loop') {
      if (nextMuted) {
        stopFallbackRecognition();
        setAudioLevel(0);
      } else if (sessionActiveRef.current && phaseRef.current === 'listening') {
        startFallbackListening();
      }
    }
  };

  /**
   * Instant Interrupt (Barge-In): tapping the glowing orb OR Interrupt button
   * immediately stops AI speech (SpeechSynthesis + Web Audio queue) and resumes listening.
   */
  const handleInterrupt = () => {
    stopSpeechSynthesis();
    stopLiveAudioPlayback();
    abortFetchRef.current?.abort();
    isSubmittingFallbackRef.current = false;

    if (!sessionActiveRef.current) {
      setPhaseSafe('ready');
      setAudioLevel(0);
      return;
    }

    if (mutedRef.current) {
      mutedRef.current = false;
      setIsMuted(false);
      mediaStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = true;
      });
    }

    setPhaseSafe('listening');
    setAudioLevel(0.2);

    if (engineModeRef.current === 'hands-free-loop') {
      startFallbackListening();
    }
  };

  const handleCycleLanguage = () => {
    const idx = LANGUAGE_CYCLE.indexOf(state.profile.answerLanguage);
    const nextLang = LANGUAGE_CYCLE[(idx + 1) % LANGUAGE_CYCLE.length];
    updateProfile({ answerLanguage: nextLang });

    // If fallback recognition is currently running, restart it with the new locale immediately
    if (
      sessionActiveRef.current &&
      engineModeRef.current === 'hands-free-loop' &&
      phaseRef.current === 'listening' &&
      !mutedRef.current
    ) {
      profileRef.current = { ...profileRef.current, answerLanguage: nextLang };
      startFallbackListening();
    }
  };

  const handleEndSession = () => {
    cleanupEverything();
  };

  const handleCloseScreen = () => {
    cleanupEverything();
    onBack();
  };

  const handleTypedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = typedQuestion.trim();
    if (!q) return;
    setTypedQuestion('');

    // If inside an active Gemini Live WS session, send text straight into the live audio session!
    if (
      sessionActiveRef.current &&
      engineModeRef.current === 'gemini-live' &&
      wsRef.current?.readyState === WebSocket.OPEN
    ) {
      setLiveUserCaption(q);
      setTurns((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', text: q }]);
      setPhaseSafe('thinking');
      wsRef.current.send(JSON.stringify({ text: q }));
      return;
    }

    // Otherwise run the conversational voice-teacher API + chunked Indian TTS
    sendFallbackQuestion(q, sessionActiveRef.current && engineModeRef.current === 'hands-free-loop');
  };

  // Visual theme tokens driven smoothly by voice state
  const stateLabel =
    phase === 'ready'
      ? 'Ready to Talk'
      : phase === 'connecting'
      ? 'Connecting...'
      : phase === 'thinking'
      ? 'Thinking...'
      : phase === 'speaking'
      ? 'Speaking...'
      : isMuted
      ? 'Microphone Muted'
      : 'Listening...';

  const stateHint =
    phase === 'ready'
      ? `Tap Start Live Call to speak naturally in ${LANGUAGE_LABELS[state.profile.answerLanguage]}`
      : phase === 'connecting'
      ? 'Opening your live voice classroom...'
      : phase === 'thinking'
      ? 'Preparing a clear explanation for you...'
      : phase === 'speaking'
      ? 'Tap the orb anytime to interrupt and ask'
      : isMuted
      ? 'Tap Unmute below to continue speaking'
      : 'Speak naturally — I am listening';

  const orbCoreGradient =
    phase === 'speaking'
      ? 'from-[#38BDF8] via-[#1E62FF] to-[#6366F1]'
      : phase === 'thinking'
      ? 'from-[#818CF8] via-[#4F46E5] to-[#1E40AF]'
      : phase === 'listening' && !isMuted
      ? 'from-[#60A5FA] via-[#2563EB] to-[#0044E5]'
      : 'from-[#3B82F6] via-[#1E62FF] to-[#0037B8]';

  const orbGlowColor =
    phase === 'speaking'
      ? 'rgba(56, 189, 248, 0.58)'
      : phase === 'thinking'
      ? 'rgba(129, 140, 248, 0.55)'
      : phase === 'listening' && !isMuted
      ? 'rgba(30, 98, 255, 0.62)'
      : 'rgba(30, 98, 255, 0.35)';

  const dynamicScale =
    phase === 'ready' || isMuted ? 1 : 1 + Math.min(0.18, audioLevel * 0.22);

  const isSessionLive = phase !== 'ready';
  const canInterrupt = phase === 'speaking' || phase === 'thinking';
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <div
      data-testid="live-voice-screen"
      data-voice-state={phase}
      className="fixed inset-0 z-[45] flex flex-col bg-gradient-to-b from-[#06133B] via-[#0B236E] to-[#0E39B8] text-white overflow-hidden select-none"
    >
      {/* Ambient Royal Blue Radial Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[520px] h-[340px] rounded-full bg-[#2E7BFF]/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 w-[440px] h-[280px] rounded-full bg-[#38BDF8]/20 blur-3xl"
      />

      {/* TOP BAR: Close, Class Badge, Language Pill, Live Captions ON/OFF */}
      <header className="relative z-20 w-full max-w-4xl mx-auto px-4 pt-4 pb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleCloseScreen}
          aria-label="Close Live Voice Teacher"
          className="min-w-[44px] min-h-[44px] rounded-full bg-white/12 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white backdrop-blur-md active:scale-95 transition-all shrink-0"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-center min-w-0">
          {/* Student Class Badge (Class 1–12) */}
          <button
            type="button"
            onClick={onOpenQuickSwitcher}
            aria-label={`Change student class (currently ${state.profile.studentClass})`}
            className="px-3 py-1.5 min-h-[38px] rounded-full bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-extrabold text-white backdrop-blur-md transition-all whitespace-nowrap"
          >
            {state.profile.studentClass}
          </button>

          {/* Language Pill (English / Hinglish / हिंदी) */}
          <button
            type="button"
            onClick={handleCycleLanguage}
            data-testid="voice-lang-pill"
            aria-label={`Switch voice language (currently ${state.profile.answerLanguage})`}
            className="px-3.5 py-1.5 min-h-[38px] rounded-full bg-[#256EFF]/45 hover:bg-[#256EFF]/65 border border-[#7AB4FF]/45 text-xs font-extrabold text-[#E8F2FF] backdrop-blur-md transition-all whitespace-nowrap"
          >
            {LANGUAGE_LABELS[state.profile.answerLanguage]}
          </button>
        </div>

        {/* Live Captions ON/OFF Toggle */}
        <button
          type="button"
          onClick={() => setCaptionsEnabled((v) => !v)}
          data-testid="voice-captions-toggle"
          aria-pressed={captionsEnabled}
          aria-label={captionsEnabled ? 'Turn Live Captions off' : 'Turn Live Captions on'}
          className={`inline-flex items-center gap-1.5 px-3 min-h-[42px] rounded-full border text-xs font-bold backdrop-blur-md active:scale-95 transition-all shrink-0 ${
            captionsEnabled
              ? 'bg-white text-[#0C1A3E] border-white shadow-md'
              : 'bg-white/12 text-white/80 border-white/15 hover:bg-white/20'
          }`}
        >
          {captionsEnabled ? <Captions className="w-4 h-4" /> : <CaptionsOff className="w-4 h-4" />}
          <span className="hidden sm:inline">{captionsEnabled ? 'Captions On' : 'Captions Off'}</span>
        </button>
      </header>

      {/* MAIN CENTER STAGE: Glowing Orb, Live Waveform & Status */}
      <main className="relative z-10 flex-1 w-full max-w-3xl mx-auto px-5 flex flex-col items-center justify-center min-h-0">
        {/* Title Pill */}
        <div className="mb-4 sm:mb-6 text-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold tracking-wide text-[#BFD9FF] uppercase">
            <Sparkles className="w-3.5 h-3.5 text-[#7DD3FC]" />
            <span>Student AI Live Teacher</span>
          </div>
        </div>

        {/* Interactive Glowing Voice Orb (Tap while speaking to interrupt immediately!) */}
        <div className="relative flex items-center justify-center my-2">
          {/* Outer pulsing sound rings when active */}
          {phase === 'listening' && !isMuted && (
            <>
              <span
                aria-hidden="true"
                className="voice-ring-pulse absolute w-52 h-52 sm:w-60 sm:h-60 rounded-full border-2 border-[#60A5FA]/50"
              />
              <span
                aria-hidden="true"
                style={{ animationDelay: '0.8s' }}
                className="voice-ring-pulse absolute w-52 h-52 sm:w-60 sm:h-60 rounded-full border-2 border-[#38BDF8]/40"
              />
            </>
          )}

          {phase === 'speaking' && (
            <>
              <span
                aria-hidden="true"
                className="voice-ring-pulse absolute w-56 h-56 sm:w-64 sm:h-64 rounded-full border-2 border-[#38BDF8]/60"
              />
              <span
                aria-hidden="true"
                style={{ animationDelay: '0.6s' }}
                className="voice-ring-pulse absolute w-56 h-56 sm:w-64 sm:h-64 rounded-full border-2 border-[#93C5FD]/45"
              />
            </>
          )}

          {/* Soft ambient halo */}
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(circle, ${orbGlowColor} 0%, rgba(14, 57, 184, 0) 72%)`,
              transform: `scale(${dynamicScale})`,
            }}
            className="absolute w-64 h-64 sm:w-76 sm:h-76 rounded-full transition-transform duration-150"
          />

          {/* Main Tappable Orb */}
          <button
            type="button"
            onClick={() => {
              if (phase === 'ready') {
                handleStartLiveCall();
              } else if (canInterrupt) {
                handleInterrupt();
              } else if (isMuted) {
                handleToggleMute();
              }
            }}
            aria-label={
              phase === 'ready'
                ? 'Start Live Voice Call'
                : canInterrupt
                ? 'Tap orb to interrupt AI Teacher and speak'
                : 'AI Voice Orb'
            }
            style={{ transform: `scale(${dynamicScale})` }}
            className={`relative w-44 h-44 sm:w-52 sm:h-52 rounded-full bg-gradient-to-br ${orbCoreGradient} shadow-[0_0_60px_rgba(30,98,255,0.65)] flex items-center justify-center overflow-hidden transition-transform duration-150 focus:outline-none focus-visible:ring-4 focus-visible:ring-white/60 ${
              phase === 'ready' ? 'voice-orb-float hover:brightness-110' : ''
            }`}
          >
            {/* Swirling inner aurora layer */}
            <div
              aria-hidden="true"
              className={`absolute inset-2 rounded-full bg-[conic-gradient(from_0deg,rgba(255,255,255,0.34),rgba(56,189,248,0.12),rgba(147,197,253,0.42),rgba(99,102,241,0.15),rgba(255,255,255,0.34))] blur-md ${
                phase === 'thinking' ? 'voice-orb-spin-fast' : 'voice-orb-spin'
              }`}
            />

            {/* Specular highlight glass sphere */}
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_58%)]"
            />

            {/* Dynamic Live Audio Waveform inside the Orb */}
            <div className="relative z-10 flex items-center justify-center gap-1.5 h-16">
              {phase === 'ready' ? (
                <div className="flex flex-col items-center gap-1.5 text-white">
                  <Mic className="w-11 h-11 drop-shadow-md" />
                  <span className="text-[11px] font-extrabold tracking-wider uppercase text-white/95">
                    Tap to Call
                  </span>
                </div>
              ) : isMuted ? (
                <MicOff className="w-11 h-11 text-white/85" />
              ) : (
                [0.45, 0.85, 1, 0.72, 0.95, 0.6, 0.42].map((weight, i) => {
                  const activeBoost =
                    phase === 'speaking'
                      ? 0.55 + weight * 0.45
                      : phase === 'thinking'
                      ? 0.35 + weight * 0.35
                      : 0.28 + Math.min(0.72, audioLevel * weight * 1.15);
                  const heightPx = Math.round(14 + activeBoost * 42);
                  return (
                    <span
                      key={i}
                      style={{
                        height: `${heightPx}px`,
                        animationDelay: `${i * 0.11}s`,
                        animationDuration: phase === 'speaking' ? '0.62s' : phase === 'thinking' ? '1.15s' : '0.95s',
                      }}
                      className="voice-wave-bar w-2 rounded-full bg-white/95 shadow-[0_0_12px_rgba(255,255,255,0.65)] transition-[height] duration-150"
                    />
                  );
                })
              )}
            </div>
          </button>
        </div>

        {/* Voice State Status Label */}
        <div className="mt-5 text-center space-y-1">
          <h1
            data-testid="voice-state-label"
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white"
          >
            {stateLabel}
          </h1>
          <p className="text-xs sm:text-sm font-medium text-[#C5DCFF] max-w-md mx-auto">
            {stateHint}
          </p>
        </div>

        {/* Friendly Microphone Permission / Iframe Restriction Card */}
        {micNotice && (
          <div
            role="alert"
            className="mt-4 w-full max-w-md rounded-2xl bg-amber-400/15 border border-amber-300/40 px-4 py-3 text-left backdrop-blur-md space-y-2"
          >
            <p className="text-xs sm:text-sm font-semibold text-amber-100 leading-relaxed">
              {micNotice.message}
            </p>
            {micNotice.inIframe && (
              <a
                href={currentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#0C1A3E] text-xs font-extrabold shadow-sm hover:bg-blue-50 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in Full Browser Tab</span>
              </a>
            )}
          </div>
        )}

        {/* Live Captions Panel (Toggleable via Top Bar CC Button) */}
        {captionsEnabled && (liveUserCaption || liveAssistantCaption || turns.length > 0) && (
          <div
            data-testid="voice-captions-panel"
            className="mt-4 w-full max-w-xl max-h-[150px] sm:max-h-[180px] overflow-y-auto no-scrollbar rounded-3xl bg-white/10 border border-white/15 px-4 py-3 backdrop-blur-md space-y-2"
          >
            {turns.slice(-2).map((t) => (
              <div key={t.id} className="text-xs sm:text-sm leading-relaxed">
                <span className="font-extrabold text-[#93C5FD] mr-1.5">
                  {t.role === 'user' ? 'You:' : 'Teacher:'}
                </span>
                <span className="text-white/95">{t.text}</span>
              </div>
            ))}

            {liveUserCaption && turns[turns.length - 1]?.text !== liveUserCaption && (
              <p className="text-xs sm:text-sm text-[#BAE6FD] font-medium">
                <span className="font-extrabold mr-1.5">You:</span>
                {liveUserCaption}
              </p>
            )}

            {liveAssistantCaption && turns[turns.length - 1]?.text !== liveAssistantCaption && (
              <p className="text-xs sm:text-sm text-white font-medium">
                <span className="font-extrabold text-[#93C5FD] mr-1.5">Teacher:</span>
                {liveAssistantCaption}
              </p>
            )}
            <div ref={captionsEndRef} />
          </div>
        )}

        {/* Optional Quick Type-to-Voice Fallback Drawer (great when mic is blocked or in quiet places) */}
        {textDrawerOpen && (
          <form
            onSubmit={handleTypedSubmit}
            className="mt-3 w-full max-w-md flex items-center gap-2 rounded-full bg-white/14 border border-white/25 p-1.5 pl-4 backdrop-blur-md"
          >
            <input
              type="text"
              value={typedQuestion}
              onChange={(e) => setTypedQuestion(e.target.value)}
              placeholder={`Type a ${state.profile.studentClass} question to hear aloud...`}
              aria-label="Type a question for Voice Teacher"
              className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-white/65 focus:outline-none min-w-0"
            />
            <button
              type="submit"
              disabled={!typedQuestion.trim() || phase === 'thinking'}
              aria-label="Send voice question"
              className="min-w-[38px] min-h-[38px] rounded-full bg-white text-[#0044E5] flex items-center justify-center disabled:opacity-40 active:scale-95 transition-all shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}
      </main>

      {/* BOTTOM CONTROLS DOCK (Gemini Live Style) */}
      <footer className="relative z-20 w-full max-w-xl mx-auto px-6 pb-7 pt-3">
        {!isSessionLive ? (
          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={handleStartLiveCall}
              data-testid="start-live-call-btn"
              className="inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-full bg-white text-[#0044E5] text-base font-extrabold shadow-[0_14px_36px_rgba(0,0,0,0.3)] hover:bg-[#EEF4FF] active:scale-95 transition-all min-h-[56px]"
            >
              <Phone className="w-5 h-5 fill-[#0044E5]" />
              <span>Start Live Call</span>
            </button>

            <button
              type="button"
              onClick={() => setTextDrawerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#BFD9FF] hover:text-white min-h-[36px] px-3"
            >
              <Keyboard className="w-4 h-4" />
              <span>{textDrawerOpen ? 'Hide Keyboard Input' : 'Type a question instead'}</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-6 sm:gap-8">
            {/* Circular Mute / Unmute Mic Button */}
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleMute}
                data-testid="voice-mute-btn"
                aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`w-15 h-15 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-all active:scale-95 border ${
                  isMuted
                    ? 'bg-white text-[#0C1A3E] border-white shadow-lg'
                    : 'bg-white/14 hover:bg-white/22 text-white border-white/20 backdrop-blur-md'
                }`}
              >
                {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
              </button>
              <span className="text-[11px] font-bold text-[#C5DCFF]">
                {isMuted ? 'Unmute' : 'Mute'}
              </span>
            </div>

            {/* Circular Tap-to-Interrupt Button */}
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={handleInterrupt}
                data-testid="voice-interrupt-btn"
                aria-label="Tap to interrupt AI Teacher"
                className={`w-16 h-16 sm:w-18 sm:h-18 rounded-full flex items-center justify-center transition-all active:scale-95 border ${
                  canInterrupt
                    ? 'bg-[#38BDF8] text-[#06133B] border-[#BAE6FD] shadow-[0_0_28px_rgba(56,189,248,0.65)] scale-105'
                    : 'bg-white/14 hover:bg-white/22 text-white border-white/20 backdrop-blur-md'
                }`}
              >
                {canInterrupt ? <Hand className="w-7 h-7" /> : <Volume2 className="w-6 h-6" />}
              </button>
              <span className="text-[11px] font-bold text-[#C5DCFF]">
                {canInterrupt ? 'Interrupt' : 'Speak Now'}
              </span>
            </div>

            {/* Circular Red End Session Button */}
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={handleEndSession}
                data-testid="voice-end-btn"
                aria-label="End live voice session"
                className="w-15 h-15 sm:w-16 sm:h-16 rounded-full bg-[#EF4444] hover:bg-[#DC2626] text-white flex items-center justify-center shadow-[0_10px_28px_rgba(239,68,68,0.45)] active:scale-95 transition-all"
              >
                <PhoneOff className="w-6 h-6" />
              </button>
              <span className="text-[11px] font-bold text-[#FECACA]">End</span>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
};
