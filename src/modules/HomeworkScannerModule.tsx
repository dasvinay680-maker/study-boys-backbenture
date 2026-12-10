import React, { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { formatAcademicMarkdown } from '../utils/formatMarkdown';
import { AlertTriangle, Camera, ImagePlus, Send, Sparkles } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { ErrorBanner, ModuleShell, ResponseActionBar, SkeletonLoader } from '../components/ModuleShell';

interface HomeworkResult {
  readable: boolean;
  unreadableReason: string;
  subject: string;
  topic: string;
  questionText: string;
  solutionMarkdown: string;
}

export const HomeworkScannerModule: React.FC<{
  onBack: () => void;
  onOpenQuickSwitcher: () => void;
}> = ({ onBack, onOpenQuickSwitcher }) => {
  const { state, logActivity } = useStudent();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<HomeworkResult | null>(null);

  // Follow-up conversation below solution
  const [followUpInput, setFollowUpInput] = useState('');
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [followUps, setFollowUps] = useState<Array<{ q: string; a: string }>>([]);

  const handleFileSelected = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid photo (JPG, PNG, or WebP).');
      return;
    }
    setError(null);
    setResult(null);
    setFollowUps([]);
    setMimeType(file.type || 'image/jpeg');

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      setImageBase64(base64);
    };
    reader.readAsDataURL(file);
  };

  const scanHomework = async () => {
    if (!imageBase64) {
      setError('Please capture a photo or choose one from your gallery first.');
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    setFollowUps([]);

    try {
      const res = await fetch('/api/homework', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          note,
          studentClass: state.profile.studentClass,
          board: state.profile.board,
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not scan homework photo.');
      setResult(data as HomeworkResult);
      if (data.readable) {
        logActivity('Homework Scanner', data.subject || 'General', `Solved: ${data.topic || 'Homework problem'}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze photo.');
    } finally {
      setLoading(false);
    }
  };

  const askFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = followUpInput.trim();
    if (!q || !result || followUpLoading) return;
    setFollowUpLoading(true);
    setError(null);
    try {
      const contextMsgs = [
        {
          role: 'user',
          text: `Homework Subject: ${result.subject}, Topic: ${result.topic}\nQuestion: ${result.questionText}`,
        },
        { role: 'assistant', text: result.solutionMarkdown },
        ...followUps.flatMap((f) => [
          { role: 'user', text: f.q },
          { role: 'assistant', text: f.a },
        ]),
        { role: 'user', text: q },
      ];
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: contextMsgs,
          mode: 'detailed',
          studentClass: state.profile.studentClass,
          board: state.profile.board,
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Follow-up failed.');
      setFollowUps((prev) => [...prev, { q, a: data.reply }]);
      setFollowUpInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not answer follow-up.');
    } finally {
      setFollowUpLoading(false);
    }
  };

  return (
    <ModuleShell
      title="AI Homework Scanner"
      subtitle="Snap a clear photo of your notebook or textbook question"
      onBack={onBack}
      onOpenQuickSwitcher={onOpenQuickSwitcher}
    >
      <div className="space-y-5">
        {/* Pastel Sky Blue Upload Card */}
        <div className="rounded-[26px] bg-gradient-to-br from-[#E4F0FF] to-[#F6FAFF] p-5 border border-[#C9E0FF] student-card-shadow">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              className="flex items-center justify-center gap-2.5 py-4 px-5 rounded-2xl bg-gradient-to-r from-[#1E62FF] to-[#0044E5] text-white font-bold text-sm shadow-md hover:opacity-95 active:scale-[0.98] transition-all min-h-[52px]"
            >
              <Camera className="w-5 h-5" />
              <span>Take Homework Photo</span>
            </button>

            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              className="flex items-center justify-center gap-2.5 py-4 px-5 rounded-2xl bg-white text-[#1E62FF] border border-[#BFD6FF] font-bold text-sm shadow-xs hover:bg-[#EEF4FF] active:scale-[0.98] transition-all min-h-[52px]"
            >
              <ImagePlus className="w-5 h-5" />
              <span>Upload from Gallery</span>
            </button>
          </div>

          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />

          {previewUrl && (
            <div className="mt-4 space-y-3">
              <div className="rounded-2xl overflow-hidden bg-white border border-[#DCE7FF] max-h-72 flex items-center justify-center">
                <img
                  src={previewUrl}
                  alt="Uploaded homework preview"
                  className="max-h-72 object-contain"
                />
              </div>

              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note (e.g., Solve Question 3 only)"
                aria-label="Optional note about the photo"
                className="w-full px-4 py-3 rounded-2xl bg-white border border-[#D4E3FF] text-sm focus:outline-none focus:ring-2 focus:ring-[#1E62FF]/30"
              />

              <button
                type="button"
                onClick={scanHomework}
                disabled={loading}
                className="w-full py-3.5 rounded-2xl bg-[#0C1A3E] text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#16295A] disabled:opacity-50 transition-all min-h-[48px]"
              >
                <Sparkles className="w-4 h-4" />
                <span>{loading ? 'Scanning Photo...' : 'Solve Homework Step-by-Step'}</span>
              </button>
            </div>
          )}

          {!previewUrl && (
            <p className="text-xs text-slate-600 mt-3 text-center">
              Tip: Place your textbook or notebook in good light and keep the full question in focus.
            </p>
          )}
        </div>

        {loading && <SkeletonLoader label="Reading your photo and preparing a step-by-step solution..." />}
        {error && <ErrorBanner message={error} onRetry={imageBase64 ? scanHomework : undefined} />}

        {/* Unreadable Photo Guard */}
        {result && !result.readable && (
          <div
            role="alert"
            className="rounded-[24px] bg-amber-50 border border-amber-200 p-5 flex items-start gap-3.5"
          >
            <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-extrabold text-amber-900">Please Upload a Clearer Photo</h2>
              <p className="text-sm text-amber-800 mt-1 leading-relaxed">
                {result.unreadableReason ||
                  'This photo looks blurry, cropped, or hard to read. To make sure you get the right answer, please retake the photo in bright light with the full question visible.'}
              </p>
            </div>
          </div>
        )}

        {/* Readable Solution */}
        {result && result.readable && (
          <div className="rounded-[26px] bg-white p-5 sm:p-6 student-card-shadow border border-[#E8F0FF] space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
              <span className="text-[#1E62FF] font-extrabold">{result.subject}</span>
              <span aria-hidden="true">·</span>
              <span>{result.topic}</span>
            </div>

            {result.questionText && (
              <div className="rounded-2xl bg-[#F4F8FF] p-3.5 border border-[#DCE7FF]">
                <p className="text-xs font-bold text-[#1E62FF] mb-1">Detected Question</p>
                <p className="text-sm font-medium text-[#0C1A3E]">{result.questionText}</p>
              </div>
            )}

            <div className="student-prose text-sm">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{formatAcademicMarkdown(result.solutionMarkdown)}</ReactMarkdown>
            </div>

            <ResponseActionBar
              textToCopy={`Question: ${result.questionText}\n\n${result.solutionMarkdown}`}
              savePayload={{
                title: `Homework: ${result.topic || result.subject}`,
                subject: result.subject || 'Homework',
                chapter: result.topic || 'Scanned Solution',
                sourceModule: 'Homework Scanner',
                content: `**Question:** ${result.questionText}\n\n${result.solutionMarkdown}`,
              }}
              pdfPayload={{
                title: `${result.subject} — ${result.topic}`,
                subtitle: `${state.profile.studentClass} · Homework Scanner Solution`,
                bodyText: `Question:\n${result.questionText}\n\nSolution:\n${result.solutionMarkdown}`,
              }}
            />

            {/* Follow-up Q&A */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <h3 className="text-sm font-extrabold text-[#0C1A3E]">Still have a doubt about this step?</h3>
              {followUps.map((f, idx) => (
                <div key={idx} className="space-y-2">
                  <div className="rounded-2xl bg-[#EEF4FF] px-3.5 py-2.5 text-xs font-bold text-[#0C1A3E]">
                    You: {f.q}
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3.5 student-prose text-sm">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{formatAcademicMarkdown(f.a)}</ReactMarkdown>
                  </div>
                </div>
              ))}
              {followUpLoading && <SkeletonLoader label="Explaining your follow-up..." />}
              <form onSubmit={askFollowUp} className="flex items-center gap-2">
                <input
                  type="text"
                  value={followUpInput}
                  onChange={(e) => setFollowUpInput(e.target.value)}
                  placeholder="Ask a follow-up question about this solution..."
                  aria-label="Follow-up question"
                  className="flex-1 px-4 py-3 rounded-2xl bg-[#F4F8FF] border border-[#DCE7FF] text-sm focus:outline-none focus:ring-2 focus:ring-[#1E62FF]/30"
                />
                <button
                  type="submit"
                  disabled={followUpLoading || !followUpInput.trim()}
                  aria-label="Send follow-up"
                  className="min-w-[46px] min-h-[46px] rounded-2xl bg-[#1E62FF] text-white flex items-center justify-center disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </ModuleShell>
  );
};
