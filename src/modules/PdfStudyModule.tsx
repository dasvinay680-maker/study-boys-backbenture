import React, { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { formatAcademicMarkdown } from '../utils/formatMarkdown';
import { FileText, Sparkles, Upload } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { ErrorBanner, ModuleShell, ResponseActionBar, SkeletonLoader } from '../components/ModuleShell';

type DocAction = 'summarize' | 'ask' | 'mcq' | 'revision';

const ACCEPTED_EXT = '.pdf,.docx,.xlsx,.pptx,.txt';

function inferMime(file: File): string {
  if (file.type) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (lower.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (lower.endsWith('.pptx')) return 'application/vnd.presentationml.presentation';
  return 'text/plain';
}

export const PdfStudyModule: React.FC<{
  onBack: () => void;
  onOpenQuickSwitcher: () => void;
}> = ({ onBack, onOpenQuickSwitcher }) => {
  const { state, logActivity } = useStudent();
  const fileRef = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState<string | null>(null);
  const [fileBase64, setFileBase64] = useState<string | null>(null);
  const [fileMime, setFileMime] = useState<string>('application/pdf');
  const [extractedText, setExtractedText] = useState<string>('');
  const [action, setAction] = useState<DocAction>('summarize');
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<string | null>(null);

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setError('Please upload a file smaller than 15 MB.');
      return;
    }
    setError(null);
    setOutput(null);
    setFileName(file.name);
    const mime = inferMime(file);
    setFileMime(mime);

    if (mime === 'text/plain') {
      file.text().then((txt) => {
        setExtractedText(txt);
        setFileBase64(null);
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      setFileBase64(base64);
      setExtractedText('');
    };
    reader.readAsDataURL(file);
  };

  const runAction = async (chosenAction: DocAction) => {
    setAction(chosenAction);
    if (!fileBase64 && !extractedText) {
      setError('Please upload a PDF, Word (.docx), Excel (.xlsx), or PowerPoint (.pptx) file first.');
      return;
    }
    if (chosenAction === 'ask' && !question.trim()) {
      setError('Please type your question about the uploaded document.');
      return;
    }

    setLoading(true);
    setError(null);
    setOutput(null);

    try {
      const res = await fetch('/api/document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileBase64,
          mimeType: fileMime,
          fileName,
          extractedText,
          action: chosenAction,
          question: question.trim(),
          studentClass: state.profile.studentClass,
          board: state.profile.board,
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not analyze uploaded document.');
      setOutput(data.content);
      logActivity('PDF Study', 'Document', `${chosenAction} on ${fileName || 'uploaded file'}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModuleShell
      title="AI PDF & Doc Study Assistant"
      subtitle="Upload PDF, Word, Excel, or PowerPoint files · Strictly grounded answers"
      onBack={onBack}
      onOpenQuickSwitcher={onOpenQuickSwitcher}
    >
      <div className="space-y-5">
        <div className="rounded-[26px] bg-gradient-to-br from-[#FEECEC] to-[#FFF9F9] p-5 border border-rose-200 student-card-shadow space-y-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full py-6 px-4 rounded-2xl border-2 border-dashed border-rose-300 bg-white hover:bg-rose-50/50 transition-colors flex flex-col items-center justify-center gap-2 text-center"
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
              {fileName ? <FileText className="w-6 h-6" /> : <Upload className="w-6 h-6" />}
            </div>
            <p className="text-sm font-extrabold text-[#0C1A3E]">
              {fileName ? fileName : 'Upload Textbook PDF or Office File'}
            </p>
            <p className="text-xs text-slate-500">Supports .pdf, .docx, .xlsx, .pptx, .txt (up to 15 MB)</p>
          </button>

          <input
            ref={fileRef}
            type="file"
            accept={ACCEPTED_EXT}
            className="hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={loading || !fileName}
              onClick={() => runAction('summarize')}
              className="py-3 px-4 rounded-2xl bg-[#DC2626] text-white font-bold text-xs sm:text-sm shadow-sm hover:bg-rose-700 disabled:opacity-45 min-h-[44px]"
            >
              Summarize Chapter
            </button>
            <button
              type="button"
              disabled={loading || !fileName}
              onClick={() => runAction('mcq')}
              className="py-3 px-4 rounded-2xl bg-white text-rose-700 border border-rose-200 font-bold text-xs sm:text-sm hover:bg-rose-50 disabled:opacity-45 min-h-[44px]"
            >
              Generate MCQs
            </button>
            <button
              type="button"
              disabled={loading || !fileName}
              onClick={() => runAction('revision')}
              className="py-3 px-4 rounded-2xl bg-white text-rose-700 border border-rose-200 font-bold text-xs sm:text-sm hover:bg-rose-50 disabled:opacity-45 min-h-[44px]"
            >
              Revision Notes
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction('ask');
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a specific question from this uploaded document..."
              aria-label="Ask question about uploaded document"
              className="flex-1 px-4 py-3 rounded-2xl bg-white border border-rose-200 text-sm text-[#0C1A3E]"
            />
            <button
              type="submit"
              disabled={loading || !fileName}
              className="px-4 py-3 rounded-2xl bg-[#0C1A3E] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 disabled:opacity-45 min-h-[46px] whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>Ask Doc</span>
            </button>
          </form>
        </div>

        {loading && <SkeletonLoader label={`Reading ${fileName || 'your document'} carefully...`} />}
        {error && <ErrorBanner message={error} onRetry={() => runAction(action)} />}

        {output && (
          <div className="rounded-[26px] bg-white p-5 sm:p-6 student-card-shadow border border-[#E8F0FF]">
            <div className="student-prose text-sm">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{formatAcademicMarkdown(output)}</ReactMarkdown>
            </div>
            <ResponseActionBar
              textToCopy={output}
              savePayload={{
                title: `Doc Study (${action}): ${fileName || 'File'}`,
                subject: 'PDF Study',
                chapter: fileName || 'Uploaded Document',
                sourceModule: 'PDF Study',
                content: output,
              }}
              pdfPayload={{
                title: `Document Study — ${fileName || 'Summary'}`,
                subtitle: `${state.profile.studentClass} · Grounded Study Assistant`,
                bodyText: output,
              }}
            />
          </div>
        )}
      </div>
    </ModuleShell>
  );
};
