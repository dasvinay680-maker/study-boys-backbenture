import React, { useState } from 'react';
import {
  BookOpen,
  Brain,
  Calculator,
  CalendarCheck,
  Camera,
  ChevronRight,
  FileText,
  FlaskConical,
  Languages,
  Layers,
  MessageSquareText,
  Mic,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import type { StudyModuleId } from '../types';
import { UI_COPY } from '../utils/i18n';

interface ToolCardItem {
  id: StudyModuleId;
  title: string;
  desc: string;
  category: 'Core AI' | 'Subjects' | 'Revision & Exams';
  accent: string;
  icon: React.ReactNode;
}

const ALL_13_TOOLS: ToolCardItem[] = [
  {
    id: 'chat',
    title: 'AI Personal Teacher',
    desc: 'Ask any doubt in Simple or Step-by-Step mode with conversation memory.',
    category: 'Core AI',
    accent: 'bg-[#DCEBFF] text-[#1E62FF]',
    icon: <MessageSquareText className="w-6 h-6" />,
  },
  {
    id: 'homework',
    title: 'AI Homework Scanner',
    desc: 'Snap a photo or upload homework for subject detection & step-by-step solutions.',
    category: 'Core AI',
    accent: 'bg-[#DBEAFE] text-[#1D4ED8]',
    icon: <Camera className="w-6 h-6" />,
  },
  {
    id: 'notes',
    title: 'AI Notes Maker',
    desc: 'Generate structured CBSE/State Board chapter notes & download formatted PDFs.',
    category: 'Revision & Exams',
    accent: 'bg-[#EFE2FF] text-[#7C3AED]',
    icon: <BookOpen className="w-6 h-6" />,
  },
  {
    id: 'quiz',
    title: 'AI Quiz Generator',
    desc: 'Practice MCQs, True/False & Fill in the Blanks with instant graded explanations.',
    category: 'Revision & Exams',
    accent: 'bg-[#D1FAE5] text-[#059669]',
    icon: <Brain className="w-6 h-6" />,
  },
  {
    id: 'math',
    title: 'AI Math Solver',
    desc: '5-step teaching format: Given, Formula, Calculation, Answer & Explanation.',
    category: 'Subjects',
    accent: 'bg-[#E0E7FF] text-[#4338CA]',
    icon: <Calculator className="w-6 h-6" />,
  },
  {
    id: 'science',
    title: 'AI Science Teacher',
    desc: 'Physics, Chemistry & Biology concepts, formulas, diagrams & real-life examples.',
    category: 'Subjects',
    accent: 'bg-[#CFFAFE] text-[#0E7490]',
    icon: <FlaskConical className="w-6 h-6" />,
  },
  {
    id: 'english',
    title: 'AI English Teacher',
    desc: 'Grammar, Tenses, Essay/Letter writing & difficult words with Hindi meanings.',
    category: 'Subjects',
    accent: 'bg-[#E0F2FE] text-[#0369A1]',
    icon: <BookOpen className="w-6 h-6" />,
  },
  {
    id: 'translator',
    title: 'AI Translator + Live Speech',
    desc: 'Hindi ↔ English ↔ Hinglish text translator & live speech-to-speech interpreter.',
    category: 'Core AI',
    accent: 'bg-[#FFEDD5] text-[#C2410C]',
    icon: <Languages className="w-6 h-6" />,
  },
  {
    id: 'pdf',
    title: 'AI PDF & Doc Study Assistant',
    desc: 'Upload PDF, Word, Excel or PPT files to summarize, ask doubts & generate MCQs.',
    category: 'Core AI',
    accent: 'bg-[#FEE2E2] text-[#DC2626]',
    icon: <FileText className="w-6 h-6" />,
  },
  {
    id: 'voice',
    title: 'AI Voice Teacher',
    desc: 'Tap to speak in Hindi or English and hear your AI teacher explain aloud.',
    category: 'Core AI',
    accent: 'bg-[#E0F2FE] text-[#0284C7]',
    icon: <Mic className="w-6 h-6" />,
  },
  {
    id: 'flashcards',
    title: 'AI Flashcard Maker',
    desc: '3D flip flashcards from chapters, notes or PDFs with Got It / Need Revision mode.',
    category: 'Revision & Exams',
    accent: 'bg-[#FEF3C7] text-[#B45309]',
    icon: <Layers className="w-6 h-6" />,
  },
  {
    id: 'planner',
    title: 'Smart Study Planner',
    desc: 'Track chapters, exam countdowns & generate smart AI revision timetables.',
    category: 'Revision & Exams',
    accent: 'bg-[#F3E8FF] text-[#7E22CE]',
    icon: <CalendarCheck className="w-6 h-6" />,
  },
  {
    id: 'study-group',
    title: 'Study Group',
    desc: 'Catch up on missed school days, share class Q&As & notebook photos in a year-round study bank.',
    category: 'Core AI',
    accent: 'bg-[#DBEAFE] text-[#1E62FF]',
    icon: <Users className="w-6 h-6" />,
  },
  {
    id: 'progress',
    title: 'Student Progress Tracker',
    desc: 'Real quiz scores, study timeline, saved notes & AI weak-topic recommendations.',
    category: 'Revision & Exams',
    accent: 'bg-[#DCFCE7] text-[#15803D]',
    icon: <TrendingUp className="w-6 h-6" />,
  },
];

export const StudyHubScreen: React.FC<{
  onOpenModule: (id: StudyModuleId) => void;
  onOpenQuickSwitcher: () => void;
}> = ({ onOpenModule, onOpenQuickSwitcher }) => {
  const { state } = useStudent();
  const t = UI_COPY[state.profile.uiLanguage];
  const [filter, setFilter] = useState<'All' | 'Core AI' | 'Subjects' | 'Revision & Exams'>('All');
  const [query, setQuery] = useState('');

  const visible = ALL_13_TOOLS.filter((tool) => {
    const matchCat = filter === 'All' || tool.category === filter;
    const q = query.trim().toLowerCase();
    const matchQuery = !q || tool.title.toLowerCase().includes(q) || tool.desc.toLowerCase().includes(q);
    return matchCat && matchQuery;
  });

  return (
    <div className="pb-24 lg:pb-10 px-4 lg:px-8 pt-5 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0C1A3E]">{t.allToolsTitle}</h1>
          <p className="text-sm text-slate-600 mt-0.5">{t.allToolsSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={onOpenQuickSwitcher}
          className="px-4 py-2 min-h-[42px] rounded-full bg-white border border-[#CFE0FF] text-xs font-bold text-[#1E62FF] shadow-xs hover:bg-[#EEF4FF] whitespace-nowrap"
        >
          {state.profile.studentClass} · {state.profile.board} · {state.profile.answerLanguage}
        </button>
      </div>

      {/* Search + Category Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any of the 14 study tools..."
            aria-label="Search study tools"
            className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white border border-[#DCE7FF] text-sm text-[#0C1A3E] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E62FF]/30"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(['All', 'Core AI', 'Subjects', 'Revision & Exams'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`px-3.5 py-2.5 min-h-[42px] rounded-2xl text-xs font-bold whitespace-nowrap transition-all ${
                filter === cat
                  ? 'bg-[#1E62FF] text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-[#E2ECFF] hover:bg-[#F4F8FF]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* 13 Tools Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {visible.map((tool) => (
          <button
            key={tool.id}
            type="button"
            onClick={() => onOpenModule(tool.id)}
            className="group text-left rounded-[22px] bg-white p-4 student-card-shadow border border-[#E8F0FF] hover:border-[#BFD4FF] hover:-translate-y-0.5 active:scale-[0.99] transition-all flex items-start gap-3.5"
          >
            <div className={`w-12 h-12 rounded-2xl ${tool.accent} flex items-center justify-center shrink-0`}>
              {tool.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-extrabold text-[#0C1A3E] truncate">{tool.title}</h2>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#1E62FF] group-hover:translate-x-0.5 transition-all shrink-0" />
              </div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{tool.desc}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
