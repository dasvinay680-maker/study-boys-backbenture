import { jsPDF } from 'jspdf';

export function downloadFormattedPdf(params: {
  title: string;
  subtitle: string;
  bodyText: string;
  fileName?: string;
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const marginX = 44;
  const maxWidth = 507;
  let cursorY = 54;

  // Header band
  doc.setFillColor(30, 98, 255);
  doc.roundedRect(marginX, 32, maxWidth, 56, 10, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Student AI — Study Notes', marginX + 16, 56);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(params.subtitle.slice(0, 90), marginX + 16, 74);

  cursorY = 114;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  const titleLines = doc.splitTextToSize(params.title, maxWidth);
  doc.text(titleLines, marginX, cursorY);
  cursorY += titleLines.length * 20 + 12;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);

  const cleanBody = params.bodyText
    .replace(/\*\*/g, '')
    .replace(/#{1,6}\s*/g, '\n')
    .replace(/`/g, '');

  const paragraphs = cleanBody.split('\n');
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      cursorY += 8;
      continue;
    }
    const wrapped = doc.splitTextToSize(trimmed, maxWidth);
    for (const line of wrapped) {
      if (cursorY > 780) {
        doc.addPage();
        cursorY = 50;
      }
      doc.text(line, marginX, cursorY);
      cursorY += 16;
    }
    cursorY += 4;
  }

  const safeName = (params.fileName || params.title || 'student-ai-notes')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  doc.save(`${safeName || 'student-ai-notes'}.pdf`);
}

export function speakText(text: string, language: 'English' | 'Hindi' | 'Hinglish', onEnd?: () => void) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }
  window.speechSynthesis.cancel();
  const clean = text.replace(/[*#_`~>\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) {
    onEnd?.();
    return;
  }
  const utterance = new SpeechSynthesisUtterance(clean.slice(0, 2800));
  utterance.lang = language === 'Hindi' ? 'hi-IN' : 'en-IN';
  utterance.rate = 0.96;
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
