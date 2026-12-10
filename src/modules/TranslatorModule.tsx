import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Mic, MicOff, Radio, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { speakText, stopSpeaking } from '../utils/pdfExport';
import { ErrorBanner, ModuleShell, SkeletonLoader } from '../components/ModuleShell';

type Direction = 'en-hi' | 'hi-en' | 'hinglish-hi' | 'hi-hinglish';

const DIRECTIONS: Array<{ id: Direction; label: string; from: string; to: string; fromLang: 'English' | 'Hindi' | 'Hinglish'; toLang: 'English' | 'Hindi' | 'Hinglish' }> = [
  { id: 'en-hi', label: 'English → Hindi', from: 'English', to: 'हिंदी (Hindi)', fromLang: 'English', toLang: 'Hindi' },
  { id: 'hi-en', label: 'Hindi → English', from: 'हिंदी (Hindi)', to: 'English', fromLang: 'Hindi', toLang: 'English' },
  { id: 'hinglish-hi', label: 'Hinglish → Hindi', from: 'Hinglish', to: 'हिंदी (Hindi)', fromLang: 'Hinglish', toLang: 'Hindi' },
  { id: 'hi-hinglish', label: 'Hindi → Hinglish', from: 'हिंदी (Hindi)', to: 'Hinglish', fromLang: 'Hindi', toLang: 'Hinglish' },
];

interface TranslationResult {
  translatedText: string;
  pronunciationHint: string;
  keyWords: Array<{ source: string; target: string }>;
}

function float32ToBase64Pcm16(float32: Float32Array): string {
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

function base64Pcm24ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const samples = new Float32Array(bytes.byteLength / 2);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = view.getInt16(i * 2, true) / 32768;
  }
  return samples;
}

export const TranslatorModule: React.FC<{
  onBack: () => void;
  onOpenQuickSwitcher: () => void;
}> = ({ onBack, onOpenQuickSwitcher }) => {
  const { logActivity } = useStudent();
  const [tab, setTab] = useState<'text' | 'live'>('text');
  const [direction, setDirection] = useState<Direction>('en-hi');
  const [inputText, setInputText] = useState('');
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [speakingSide, setSpeakingSide] = useState<'in' | 'out' | null>(null);

  // Live speech-to-speech state (gemini-4-live-translate)
  const [liveTarget, setLiveTarget] = useState<'hi' | 'en'>('hi');
  const [liveActive, setLiveActive] = useState(false);
  const [liveStatus, setLiveStatus] = useState('Tap the microphone to begin real-time speech translation.');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveInTranscript, setLiveInTranscript] = useState('');
  const [liveOutTranscript, setLiveOutTranscript] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);

  const activeDir = DIRECTIONS.find((d) => d.id === direction) || DIRECTIONS[0];

  const handleSwap = () => {
    const swapMap: Record<Direction, Direction> = {
      'en-hi': 'hi-en',
      'hi-en': 'en-hi',
      'hinglish-hi': 'hi-hinglish',
      'hi-hinglish': 'hinglish-hi',
    };
    setDirection(swapMap[direction]);
    if (result?.translatedText) {
      setInputText(result.translatedText);
      setResult(null);
    }
  };

  const translateNow = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputText.trim()) {
      setError('Please enter text to translate.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: inputText.trim(), direction }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Translation failed.');
      setResult(data as TranslationResult);
      logActivity('Translator', 'Languages', `Translated (${activeDir.label})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setLoading(false);
    }
  };

  const toggleSpeak = (side: 'in' | 'out', text: string, lang: 'English' | 'Hindi' | 'Hinglish') => {
    if (speakingSide === side) {
      stopSpeaking();
      setSpeakingSide(null);
      return;
    }
    setSpeakingSide(side);
    speakText(text, lang, () => setSpeakingSide(null));
  };

  const stopLiveTranslation = () => {
    setLiveActive(false);
    setLiveStatus('Live translation paused. Tap to speak again.');
    try {
      processorRef.current?.disconnect();
    } catch {}
    processorRef.current = null;
    try {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    } catch {}
    streamRef.current = null;
    try {
      inputCtxRef.current?.close();
      outputCtxRef.current?.close();
    } catch {}
    inputCtxRef.current = null;
    outputCtxRef.current = null;
    try {
      wsRef.current?.close();
    } catch {}
    wsRef.current = null;
    nextStartTimeRef.current = 0;
  };

  const startLiveTranslation = async () => {
    setLiveError(null);
    setLiveInTranscript('');
    setLiveOutTranscript('');
    setLiveStatus('Requesting microphone access...');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live-translate?targetLang=${liveTarget}`);
      wsRef.current = ws;

      ws.onopen = () => {
        setLiveStatus('Connecting to live speech interpreter...');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.ready) {
            setLiveActive(true);
            setLiveStatus(
              liveTarget === 'hi'
                ? 'Listening! Speak in English to hear instant Hindi translation...'
                : 'Listening! Speak in Hindi to hear instant English translation...'
            );
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;
            source.connect(processor);
            processor.connect(inputCtx.destination);
            processor.onaudioprocess = (ev) => {
              if (ws.readyState !== WebSocket.OPEN) return;
              const pcm = float32ToBase64Pcm16(ev.inputBuffer.getChannelData(0));
              ws.send(JSON.stringify({ audio: pcm }));
            };
          }
          if (msg.inputTranscript) {
            setLiveInTranscript((prev) => `${prev} ${msg.inputTranscript}`.trim());
          }
          if (msg.outputTranscript) {
            setLiveOutTranscript((prev) => `${prev} ${msg.outputTranscript}`.trim());
          }
          if (msg.audio && outputCtxRef.current) {
            const samples = base64Pcm24ToFloat32(msg.audio);
            const buffer = outputCtxRef.current.createBuffer(1, samples.length, 24000);
            buffer.copyToChannel(samples, 0);
            const src = outputCtxRef.current.createBufferSource();
            src.buffer = buffer;
            src.connect(outputCtxRef.current.destination);
            const now = outputCtxRef.current.currentTime;
            const startAt = Math.max(now, nextStartTimeRef.current);
            src.start(startAt);
            nextStartTimeRef.current = startAt + buffer.duration;
          }
          if (msg.interrupted && outputCtxRef.current) {
            nextStartTimeRef.current = outputCtxRef.current.currentTime;
          }
          if (msg.error) {
            setLiveError(msg.error);
            stopLiveTranslation();
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onerror = () => {
        setLiveError('Could not connect to live speech translation right now. Please try Text Translator or retry.');
        stopLiveTranslation();
      };

      ws.onclose = () => {
        setLiveActive(false);
      };
    } catch {
      setLiveError('Microphone permission was denied. Please allow microphone access to use Live Speech Translation.');
      stopLiveTranslation();
    }
  };

  useEffect(() => {
    return () => {
      stopSpeaking();
      stopLiveTranslation();
    };
  }, []);

  return (
    <ModuleShell
      title="AI Translator"
      subtitle="Hindi ↔ English ↔ Hinglish text & real-time speech translation"
      onBack={onBack}
      onOpenQuickSwitcher={onOpenQuickSwitcher}
    >
      <div className="space-y-5">
        {/* Mode Switcher: Text Translator vs Live Speech-to-Speech */}
        <div className="inline-flex bg-white p-1.5 rounded-2xl border border-[#FFE1C2] student-card-shadow">
          <button
            type="button"
            onClick={() => {
              stopLiveTranslation();
              setTab('text');
            }}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all min-h-[40px] ${
              tab === 'text' ? 'bg-[#EA580C] text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            Text Translator
          </button>
          <button
            type="button"
            onClick={() => setTab('live')}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all min-h-[40px] inline-flex items-center gap-1.5 ${
              tab === 'live' ? 'bg-[#EA580C] text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Live Speech Translation</span>
          </button>
        </div>

        {tab === 'text' ? (
          <form onSubmit={translateNow} className="space-y-4">
            {/* 4 Direction Pills */}
            <div className="flex flex-wrap gap-1.5">
              {DIRECTIONS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDirection(d.id)}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-bold transition-all min-h-[38px] ${
                    direction === d.id
                      ? 'bg-[#EA580C] text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-orange-200 hover:bg-orange-50'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {/* Dual-Box Card UI */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-stretch">
              {/* Input Card */}
              <div className="rounded-[24px] bg-gradient-to-br from-[#FFF3E6] to-white p-4 border border-orange-200 student-card-shadow flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-orange-800">{activeDir.from}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleSpeak('in', inputText, activeDir.fromLang)}
                      disabled={!inputText.trim()}
                      aria-label="Listen to input text"
                      className="min-w-[36px] min-h-[36px] rounded-xl bg-white text-orange-700 flex items-center justify-center border border-orange-100 disabled:opacity-40"
                    >
                      {speakingSide === 'in' ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={handleSwap}
                      aria-label="Swap translation direction"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white text-xs font-bold text-orange-700 border border-orange-200 hover:bg-orange-50"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>Swap</span>
                    </button>
                  </div>
                </div>
                <textarea
                  rows={5}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={`Type or paste ${activeDir.from} text here...`}
                  aria-label="Text to translate"
                  className="flex-1 w-full bg-transparent text-sm text-[#0C1A3E] placeholder:text-slate-400 focus:outline-none resize-none"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="mt-3 w-full py-3 rounded-2xl bg-gradient-to-r from-[#EA580C] to-[#D94600] text-white font-bold text-sm shadow-md inline-flex items-center justify-center gap-2 min-h-[44px] disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{loading ? 'Translating...' : 'Translate Now'}</span>
                </button>
              </div>

              {/* Output Card */}
              <div className="rounded-[24px] bg-white p-4 border border-[#E8F0FF] student-card-shadow flex flex-col justify-between min-h-[210px]">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-extrabold text-[#1E62FF]">{activeDir.to}</span>
                    {result && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleSpeak('out', result.translatedText, activeDir.toLang)}
                          aria-label="Listen to translation"
                          className="min-w-[36px] min-h-[36px] rounded-xl bg-[#EEF4FF] text-[#1E62FF] flex items-center justify-center"
                        >
                          {speakingSide === 'out' ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(result.translatedText);
                            setCopied(true);
                            setTimeout(() => setCopied(false), 1600);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-700"
                        >
                          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copied ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {loading ? (
                    <SkeletonLoader label="Translating clearly..." />
                  ) : result ? (
                    <div className="space-y-3">
                      <p className="text-base font-semibold text-[#0C1A3E] leading-relaxed whitespace-pre-wrap">
                        {result.translatedText}
                      </p>
                      {result.pronunciationHint && (
                        <p className="text-xs text-slate-500 bg-[#F4F8FF] p-2.5 rounded-xl">
                          <strong>Pronunciation / Tip:</strong> {result.pronunciationHint}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-400 mt-8 text-center">
                      Your translation will appear here with voice playback & key vocabulary.
                    </p>
                  )}
                </div>

                {result && result.keyWords?.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                    {result.keyWords.map((kw, i) => (
                      <span key={i} className="text-xs text-slate-600">
                        <strong className="text-[#0C1A3E]">{kw.source}</strong> = {kw.target}
                        {i < result.keyWords.length - 1 ? ' · ' : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {error && <ErrorBanner message={error} onRetry={() => translateNow()} />}
          </form>
        ) : (
          /* Real-time Speech-to-Speech Live Translation (gemini-4-live-translate) */
          <div className="rounded-[26px] bg-white p-6 student-card-shadow border border-[#FFE1C2] space-y-5 text-center">
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={liveActive}
                onClick={() => setLiveTarget('hi')}
                className={`px-4 py-2 rounded-2xl text-xs font-bold min-h-[40px] ${
                  liveTarget === 'hi' ? 'bg-[#EA580C] text-white' : 'bg-orange-50 text-orange-900'
                }`}
              >
                Speak English → Hear Hindi
              </button>
              <button
                type="button"
                disabled={liveActive}
                onClick={() => setLiveTarget('en')}
                className={`px-4 py-2 rounded-2xl text-xs font-bold min-h-[40px] ${
                  liveTarget === 'en' ? 'bg-[#EA580C] text-white' : 'bg-orange-50 text-orange-900'
                }`}
              >
                Speak Hindi → Hear English
              </button>
            </div>

            <div className="py-4">
              <button
                type="button"
                onClick={liveActive ? stopLiveTranslation : startLiveTranslation}
                aria-label={liveActive ? 'Stop live translation' : 'Start live speech translation'}
                className={`w-24 h-24 rounded-full mx-auto flex items-center justify-center text-white shadow-xl transition-all active:scale-95 ${
                  liveActive
                    ? 'bg-rose-600 ring-8 ring-rose-100 animate-pulse'
                    : 'bg-gradient-to-br from-[#EA580C] to-[#F97316] ring-8 ring-orange-100'
                }`}
              >
                {liveActive ? <MicOff className="w-10 h-10" /> : <Mic className="w-10 h-10" />}
              </button>
              <p className="text-sm font-bold text-[#0C1A3E] mt-4">{liveStatus}</p>
            </div>

            {liveError && <ErrorBanner message={liveError} />}

            {(liveInTranscript || liveOutTranscript) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                <div className="rounded-2xl bg-[#F4F8FF] p-4 border border-[#DCE7FF]">
                  <p className="text-xs font-extrabold text-[#1E62FF] mb-1">You Said</p>
                  <p className="text-sm text-[#0C1A3E]">{liveInTranscript || '...'}</p>
                </div>
                <div className="rounded-2xl bg-[#FFF6EC] p-4 border border-orange-200">
                  <p className="text-xs font-extrabold text-[#EA580C] mb-1">Live Translation</p>
                  <p className="text-sm text-[#0C1A3E]">{liveOutTranscript || '...'}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </ModuleShell>
  );
};
