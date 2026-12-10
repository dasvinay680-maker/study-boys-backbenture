import React, { useState } from 'react';
import { ArrowRight, Bell, ChevronRight, Mic, Send, Zap } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import type { StudyModuleId } from '../types';
import { UI_COPY } from '../utils/i18n';
import { getMotivationalMessage } from '../utils/progress';
import { ExploreTileIcon, GraduationCap3D, RisingChartIllustration, Trophy3D } from './BrandIcons';

const HERO_MASCOT_IMG = '/src/assets/images/student_hero_mascot_1796882280507.jpg';
const AVATAR_IMG = '/src/assets/images/student_profile_avatar_1796882279077.jpg';
const HOMEWORK_ICON_IMG = '/src/assets/images/icon_homework_scanner_1796882280761.jpg';
const NOTES_ICON_IMG = '/src/assets/images/icon_notes_maker_1796882280619.jpg';
const QUIZ_ICON_IMG = '/src/assets/images/icon_quiz_generator_1796882279979.jpg';
const TRANSLATOR_ICON_IMG = '/src/assets/images/icon_translator_tiles_1796882287184.jpg';

interface HomeScreenProps {
  onOpenModule: (moduleId: StudyModuleId) => void;
  onAskFromHero: (question: string) => void;
  onOpenStudyHub: () => void;
  onOpenProgress: () => void;
  onOpenQuickSwitcher: () => void;
  onOpenNotifications: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onOpenModule,
  onAskFromHero,
  onOpenStudyHub,
  onOpenProgress,
  onOpenQuickSwitcher,
  onOpenNotifications,
}) => {
  const { state, overallProgress, unreadCount } = useStudent();
  const [heroQuestion, setHeroQuestion] = useState('');
  const [mascotFailed, setMascotFailed] = useState(false);
  const t = UI_COPY[state.profile.uiLanguage];

  const handleSubmitHero = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = heroQuestion.trim();
    if (!trimmed) {
      onOpenModule('chat');
      return;
    }
    onAskFromHero(trimmed);
    setHeroQuestion('');
  };

  const primaryCards: Array<{
    id: StudyModuleId;
    title: string;
    subtitle: string;
    iconSrc: string;
    gradient: string;
    subtitleColor: string;
    arrowBg: string;
  }> = [
    {
      id: 'homework',
      title: t.homeworkScanner,
      subtitle: t.solveFromPhoto,
      iconSrc: HOMEWORK_ICON_IMG,
      gradient: 'from-[#D7EAFF] via-[#CBE3FF] to-[#B7D7FF]',
      subtitleColor: 'text-[#1E54B7]',
      arrowBg: 'bg-[#1E62FF]',
    },
    {
      id: 'notes',
      title: t.aiNotesMaker,
      subtitle: t.getChapterNotes,
      iconSrc: NOTES_ICON_IMG,
      gradient: 'from-[#EFE1FF] via-[#E8D5FF] to-[#DEC5FF]',
      subtitleColor: 'text-[#6B21A8]',
      arrowBg: 'bg-[#7C3AED]',
    },
    {
      id: 'quiz',
      title: t.aiQuizGenerator,
      subtitle: t.testYourKnowledge,
      iconSrc: QUIZ_ICON_IMG,
      gradient: 'from-[#D2F8DF] via-[#C1F3D3] to-[#ADEEC5]',
      subtitleColor: 'text-[#047857]',
      arrowBg: 'bg-[#059669]',
    },
    {
      id: 'translator',
      title: t.translator,
      subtitle: t.hindiEnglish,
      iconSrc: TRANSLATOR_ICON_IMG,
      gradient: 'from-[#FFE8CE] via-[#FFDFBC] to-[#FFD2A4]',
      subtitleColor: 'text-[#B45309]',
      arrowBg: 'bg-[#EA580C]',
    },
  ];

  const exploreItems: Array<{ id: StudyModuleId; label: string; kind: string }> = [
    { id: 'math', label: t.mathSolver, kind: 'math' },
    { id: 'science', label: t.scienceTeacher, kind: 'science' },
    { id: 'english', label: t.englishTeacher, kind: 'english' },
    { id: 'pdf', label: t.pdfStudy, kind: 'pdf' },
    { id: 'flashcards', label: t.flashcards, kind: 'flashcards' },
    { id: 'voice', label: t.voiceTeacher, kind: 'voice' },
    { id: 'planner', label: t.studyPlanner, kind: 'planner' },
    { id: 'study-group', label: t.studyGroup, kind: 'group' },
  ];

  return (
    <div className="pb-20 lg:pb-6">
      {/* Top Header Bar (Matches Reference UI on Mobile; streamlined on Desktop where Sidebar already displays brand) */}
      <header className="px-4 lg:px-8 pt-3 pb-2.5 lg:pt-4 lg:pb-3 max-w-6xl mx-auto">
        <div className="flex items-center justify-between gap-3">
          {/* Left: Mobile Brand Header (hidden on lg where sidebar holds brand) */}
          <div className="flex items-center gap-2 min-w-0 lg:hidden">
            <GraduationCap3D className="w-10 h-10 shrink-0 drop-shadow-sm" />
            <div className="min-w-0">
              <div className="flex items-baseline gap-1 leading-none">
                <span className="text-[21px] font-extrabold tracking-tight text-[#0C1A3E] whitespace-nowrap">
                  Student <span className="text-[#1E62FF]">AI</span>
                </span>
              </div>
              <p className="text-[11px] font-medium text-[#3B517E] mt-0.5 truncate">
                {t.tagline}
              </p>
            </div>
          </div>

          {/* Desktop subtle board/class pill on left */}
          <div className="hidden lg:flex items-center gap-2 text-xs font-bold text-[#3B517E]">
            <span className="px-3 py-1.5 rounded-full bg-white/85 border border-[#DCE7FF] text-[#0C1A3E] shadow-xs">
              {state.profile.studentClass} · {state.profile.board} · {state.profile.answerLanguage}
            </span>
          </div>

          {/* Right: Notification Bell + Student Avatar (Class/Language Switcher) */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative min-w-[42px] min-h-[42px] rounded-full bg-white/95 border border-[#DCE7FF] flex items-center justify-center text-[#0C1A3E] shadow-sm hover:bg-white active:scale-95 transition-all"
            >
              <Bell className="w-[21px] h-[21px] stroke-[2.2]" />
              {unreadCount > 0 && (
                <span
                  data-testid="unread-badge"
                  className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white tabular-nums shadow-xs"
                >
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenQuickSwitcher}
              aria-label={`Student Profile Switcher (${state.profile.studentClass}, ${state.profile.answerLanguage})`}
              className="group flex items-center gap-2 rounded-full bg-white/95 border border-[#CFE0FF] p-0.5 lg:pr-3.5 shadow-sm hover:bg-white active:scale-95 transition-all"
            >
              <img
                src={AVATAR_IMG}
                alt="Student Avatar"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover ring-2 ring-[#7CB5FF]/60"
              />
              <div className="hidden lg:block text-left leading-tight">
                <p className="text-xs font-extrabold text-[#0C1A3E] whitespace-nowrap">
                  {state.profile.studentClass}
                </p>
                <p className="text-[11px] font-semibold text-[#1E62FF] whitespace-nowrap">
                  {state.profile.answerLanguage}
                </p>
              </div>
            </button>
          </div>
        </div>
      </header>

      <main className="px-4 lg:px-8 max-w-6xl mx-auto space-y-3 sm:space-y-4">
        {/* 2. Hero Banner Card (Full-width Royal Blue Gradient) */}
        <section
          aria-label="Personal AI Teacher"
          className="relative overflow-hidden rounded-[24px] sm:rounded-[26px] bg-gradient-to-br from-[#2374FF] via-[#1E62FF] to-[#0044E5] text-white student-hero-shadow p-3.5 sm:p-5 lg:p-6"
        >
          {/* Soft ambient arcs matching reference */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-[#4DA3FF]/25 blur-xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/3 -bottom-16 w-64 h-64 rounded-full bg-[#002DA8]/35 blur-2xl"
          />

          <div className="relative z-10 grid grid-cols-[108px_1fr] sm:grid-cols-[156px_1fr] lg:grid-cols-[176px_1fr] gap-3 sm:gap-5 items-center">
            {/* Left: Friendly 3D Indian Student Mascot */}
            <div className="relative flex items-center justify-center">
              {!mascotFailed ? (
                <div className="relative w-[106px] h-[112px] sm:w-[152px] sm:h-[152px] lg:w-[168px] lg:h-[168px] rounded-[20px] overflow-hidden shadow-md bg-[#1859EA]">
                  <img
                    src={HERO_MASCOT_IMG}
                    alt="Friendly Student AI Mascot holding books next to a glowing lightbulb"
                    referrerPolicy="no-referrer"
                    onError={() => setMascotFailed(true)}
                    className="w-full h-full object-cover object-top scale-[1.08]"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[20px] ring-1 ring-inset ring-white/15"
                  />
                </div>
              ) : (
                <div className="w-[106px] h-[112px] rounded-[20px] bg-white/15 flex items-center justify-center">
                  <GraduationCap3D className="w-14 h-14" />
                </div>
              )}
            </div>

            {/* Right: Greeting + Subtext + Personal AI Teacher Pill + Floating Input */}
            <div className="min-w-0 flex flex-col justify-center">
              <h1 className="text-[21px] sm:text-3xl lg:text-[34px] font-extrabold tracking-tight leading-tight text-white">
                {state.profile.displayName && state.profile.displayName !== 'Student'
                  ? `Hey, ${state.profile.displayName}! 👋`
                  : `${t.heyStudent} 👋`}
              </h1>
              <p className="text-[12.5px] sm:text-base text-white/90 font-medium mt-0.5 leading-snug">
                {t.whatToLearn}
              </p>

              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => onOpenModule('chat')}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0C3EC4]/55 border border-[#7AB4FF]/55 text-[#FFE57F] text-[11.5px] sm:text-sm font-bold shadow-inner hover:bg-[#0C3EC4]/75 transition-colors whitespace-nowrap"
                >
                  <Zap className="w-3.5 h-3.5 fill-[#FFD43B] text-[#FFD43B] shrink-0" />
                  <span>{t.personalAiTeacher}</span>
                </button>
              </div>

              {/* Desktop inline ask bar */}
              <form onSubmit={handleSubmitHero} className="hidden sm:flex items-center gap-2 mt-3.5 bg-white rounded-full p-1.5 pl-4 shadow-lg">
                <input
                  type="text"
                  value={heroQuestion}
                  onChange={(e) => setHeroQuestion(e.target.value)}
                  placeholder={t.askAnythingPlaceholder}
                  aria-label="Ask anything to AI Personal Teacher"
                  className="flex-1 bg-transparent text-sm text-[#0C1A3E] placeholder:text-slate-400 focus:outline-none min-w-0"
                />
                <button
                  type="button"
                  onClick={() => onOpenModule('voice')}
                  aria-label="Ask with Voice Teacher"
                  className="min-w-[38px] min-h-[38px] rounded-full text-[#0C1A3E] hover:bg-slate-100 flex items-center justify-center transition-colors shrink-0"
                >
                  <Mic className="w-5 h-5" />
                </button>
                <button
                  type="submit"
                  aria-label="Send question"
                  className="min-w-[40px] min-h-[40px] rounded-full bg-gradient-to-r from-[#256EFF] to-[#0044E5] text-white flex items-center justify-center shadow-md hover:opacity-95 active:scale-95 transition-all shrink-0"
                >
                  <Send className="w-4 h-4 translate-x-[-0.5px]" />
                </button>
              </form>
            </div>
          </div>

          {/* Mobile floating pill input bar spanning cleanly across bottom of banner */}
          <form onSubmit={handleSubmitHero} className="sm:hidden relative z-10 mt-3 flex items-center gap-1.5 bg-white rounded-full p-1 pl-4 shadow-lg">
            <input
              type="text"
              value={heroQuestion}
              onChange={(e) => setHeroQuestion(e.target.value)}
              placeholder={t.askAnythingPlaceholder}
              aria-label="Ask anything"
              className="flex-1 bg-transparent text-sm text-[#0C1A3E] placeholder:text-slate-400 focus:outline-none min-w-0"
            />
            <button
              type="button"
              onClick={() => onOpenModule('voice')}
              aria-label="Voice input"
              className="min-w-[38px] min-h-[38px] rounded-full text-[#0C1A3E] hover:bg-slate-100 flex items-center justify-center transition-colors shrink-0"
            >
              <Mic className="w-4.5 h-4.5" />
            </button>
            <button
              type="submit"
              aria-label="Send question"
              className="min-w-[38px] min-h-[38px] rounded-full bg-gradient-to-r from-[#256EFF] to-[#0044E5] text-white flex items-center justify-center shadow-md active:scale-95 transition-all shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>

        {/* 3. Primary 2x2 Feature Cards Grid */}
        <section aria-label="Primary Learning Features" className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
          {primaryCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => onOpenModule(card.id)}
              className={`group relative text-left rounded-[20px] sm:rounded-[24px] bg-gradient-to-br ${card.gradient} p-2.5 sm:p-4 lg:p-4.5 student-card-shadow hover:-translate-y-0.5 active:scale-[0.98] transition-all flex items-center gap-2 sm:gap-4 overflow-hidden min-h-[90px] sm:min-h-[112px]`}
            >
              <img
                src={card.iconSrc}
                alt={card.title}
                referrerPolicy="no-referrer"
                className="w-11 h-11 sm:w-15 sm:h-15 lg:w-17 lg:h-17 rounded-2xl object-cover shrink-0 shadow-xs mix-blend-multiply"
              />
              <div className="min-w-0 flex-1">
                <h2 className="text-[13px] sm:text-base lg:text-lg font-extrabold text-[#0C1A3E] leading-[1.18]">
                  {card.title}
                </h2>
                <p className={`text-[10.5px] sm:text-xs lg:text-sm font-semibold mt-1 leading-tight pr-5 sm:pr-7 ${card.subtitleColor}`}>
                  {card.subtitle}
                </p>
              </div>
              <span
                aria-hidden="true"
                className={`absolute bottom-2 right-2 sm:bottom-3.5 sm:right-3.5 w-5 h-5 sm:w-7 sm:h-7 rounded-full ${card.arrowBg} text-white flex items-center justify-center shadow-sm group-hover:translate-x-0.5 transition-transform`}
              >
                <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.8]" />
              </span>
            </button>
          ))}
        </section>

        {/* 4. Explore More Section */}
        <section aria-label="Explore More Tools">
          <div className="flex items-center justify-between mb-1.5 px-0.5">
            <h2 className="text-[17px] sm:text-xl font-extrabold text-[#0C1A3E]">{t.exploreMore}</h2>
            <button
              type="button"
              onClick={onOpenStudyHub}
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#1E62FF] hover:text-[#0044E5] min-h-[36px] px-1 whitespace-nowrap"
            >
              <span>{t.viewAll}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-[22px] bg-white p-2.5 sm:p-3.5 student-card-shadow border border-[#E8F0FF]">
            <div className="flex lg:grid lg:grid-cols-8 gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
              {exploreItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenModule(item.id)}
                  className="flex flex-col items-center justify-start gap-1 min-w-[66px] sm:min-w-[82px] lg:min-w-0 py-1.5 px-1 rounded-2xl hover:bg-[#F4F8FF] active:scale-95 transition-all"
                >
                  <span className="w-11 h-11 sm:w-13 sm:h-13 rounded-2xl bg-[#F4F8FF] border border-[#E6EEFF] flex items-center justify-center shadow-xs">
                    <ExploreTileIcon kind={item.kind} className="w-7 h-7 sm:w-8 sm:h-8" />
                  </span>
                  <span className="text-[10.5px] sm:text-xs font-bold text-[#0C1A3E] text-center leading-tight line-clamp-2">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Your Progress Card (100% Real Calculated Percentage — starts at 0% for new users!) */}
        <section aria-label="Your Progress">
          <button
            type="button"
            onClick={onOpenProgress}
            data-testid="home-progress-card"
            className="w-full text-left rounded-[22px] bg-white p-3.5 sm:p-4 student-card-shadow border border-[#E8F0FF] hover:border-[#BFD4FF] active:scale-[0.99] transition-all flex items-center gap-3 sm:gap-4"
          >
            <Trophy3D className="w-11 h-11 sm:w-13 sm:h-13 shrink-0" />

            <div className="flex-1 min-w-0">
              <h2 className="text-[15px] sm:text-lg font-extrabold text-[#0C1A3E] leading-tight">
                {t.yourProgress}
              </h2>
              <p className="text-[11.5px] sm:text-sm text-slate-600 font-medium mt-0.5 truncate">
                {getMotivationalMessage(overallProgress, state.profile.uiLanguage)}
              </p>

              <div className="mt-2 flex items-center gap-2.5">
                <div className="flex-1 h-2.5 rounded-full bg-[#E6EEFF] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#256EFF] to-[#0044E5] transition-all duration-500"
                    style={{ width: `${overallProgress}%` }}
                  />
                </div>
                <span
                  data-testid="home-progress-pct"
                  className="text-sm sm:text-base font-extrabold text-[#0C1A3E] tabular-nums shrink-0"
                >
                  {overallProgress}%
                </span>
              </div>
            </div>

            <RisingChartIllustration className="w-12 h-10 sm:w-15 sm:h-13 shrink-0" />
          </button>
        </section>
      </main>
    </div>
  );
};
