import React, { useEffect, useState } from 'react';
import { BarChart3, BookOpen, Home, MessageSquareText, User } from 'lucide-react';
import { StudentProvider, useStudent } from './context/StudentContext';
import type { MainTab, StudyModuleId } from './types';
import { UI_COPY } from './utils/i18n';
import { GraduationCap3D } from './components/BrandIcons';
import { HomeScreen } from './components/HomeScreen';
import { StudyHubScreen } from './components/StudyHubScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { TopAppInstallBanner } from './components/TopAppInstallBanner';
import { NotificationsDrawer, QuickSwitcherModal } from './components/QuickSwitcherModal';

// All 13 Functional Modules
import { ChatTeacherModule } from './modules/ChatTeacherModule';
import { HomeworkScannerModule } from './modules/HomeworkScannerModule';
import { NotesMakerModule } from './modules/NotesMakerModule';
import { QuizGeneratorModule } from './modules/QuizGeneratorModule';
import { MathSolverModule } from './modules/MathSolverModule';
import { ScienceTeacherModule } from './modules/ScienceTeacherModule';
import { EnglishTeacherModule } from './modules/EnglishTeacherModule';
import { TranslatorModule } from './modules/TranslatorModule';
import { PdfStudyModule } from './modules/PdfStudyModule';
import { VoiceTeacherModule } from './modules/VoiceTeacherModule';
import { ProgressTrackerModule } from './modules/ProgressTrackerModule';
import { StudyPlannerModule } from './modules/StudyPlannerModule';
import { FlashcardMakerModule } from './modules/FlashcardMakerModule';
import { StudyGroupModule } from './modules/StudyGroupModule';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F4F8FF]">
          <div className="max-w-md w-full rounded-[26px] bg-white p-6 student-card-shadow text-center space-y-3">
            <h1 className="text-xl font-extrabold text-[#0C1A3E]">Something went wrong</h1>
            <p className="text-sm text-slate-600">{this.state.message || 'Please refresh to continue learning.'}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-3 rounded-2xl bg-[#1E62FF] text-white text-sm font-bold"
            >
              Reload Student AI
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function StudentAppShell() {
  const { state } = useStudent();
  const t = UI_COPY[state.profile.uiLanguage];

  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [activeModule, setActiveModule] = useState<StudyModuleId | null>(null);
  const [pendingHeroQuestion, setPendingHeroQuestion] = useState<string | null>(null);
  const [quizPrefill, setQuizPrefill] = useState<{ subject: string; chapter: string } | null>(null);
  const [pendingJoinGroupCode, setPendingJoinGroupCode] = useState<string | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  // Deep link support for classmate Study Group invite links (?joinGroup=CODE)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const joinCode = params.get('joinGroup');
      if (joinCode && joinCode.trim().length > 0) {
        setPendingJoinGroupCode(joinCode.trim().toUpperCase());
        setActiveModule('study-group');
        params.delete('joinGroup');
        const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // Ignore URL parsing errors
    }
  }, []);

  const openModule = (mod: StudyModuleId) => {
    if (mod === 'chat') {
      setActiveTab('chat');
      setActiveModule(null);
      return;
    }
    if (mod === 'progress') {
      setActiveTab('progress');
      setActiveModule(null);
      return;
    }
    setActiveModule(mod);
  };

  const switchMainTab = (tab: MainTab) => {
    setActiveTab(tab);
    setActiveModule(null);
  };

  const handleAskFromHero = (question: string) => {
    setPendingHeroQuestion(question);
    setActiveTab('chat');
    setActiveModule(null);
  };

  const handleLaunchQuizFromScience = (subject: string, chapter: string) => {
    setQuizPrefill({ subject, chapter });
    setActiveModule('quiz');
  };

  const navItems: Array<{ id: MainTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: t.navHome, icon: <Home className="w-5 h-5" /> },
    { id: 'chat', label: t.navChat, icon: <MessageSquareText className="w-5 h-5" /> },
    { id: 'study', label: t.navStudy, icon: <BookOpen className="w-5 h-5" /> },
    { id: 'progress', label: t.navProgress, icon: <BarChart3 className="w-5 h-5" /> },
    { id: 'profile', label: t.navProfile, icon: <User className="w-5 h-5" /> },
  ];

  const renderBody = () => {
    if (activeModule) {
      switch (activeModule) {
        case 'homework':
          return <HomeworkScannerModule onBack={() => setActiveModule(null)} onOpenQuickSwitcher={() => setSwitcherOpen(true)} />;
        case 'notes':
          return <NotesMakerModule onBack={() => setActiveModule(null)} onOpenQuickSwitcher={() => setSwitcherOpen(true)} />;
        case 'quiz':
          return (
            <QuizGeneratorModule
              prefill={quizPrefill}
              onConsumedPrefill={() => setQuizPrefill(null)}
              onBack={() => setActiveModule(null)}
              onOpenQuickSwitcher={() => setSwitcherOpen(true)}
            />
          );
        case 'math':
          return <MathSolverModule onBack={() => setActiveModule(null)} onOpenQuickSwitcher={() => setSwitcherOpen(true)} />;
        case 'science':
          return (
            <ScienceTeacherModule
              onLaunchQuiz={handleLaunchQuizFromScience}
              onBack={() => setActiveModule(null)}
              onOpenQuickSwitcher={() => setSwitcherOpen(true)}
            />
          );
        case 'english':
          return <EnglishTeacherModule onBack={() => setActiveModule(null)} onOpenQuickSwitcher={() => setSwitcherOpen(true)} />;
        case 'translator':
          return <TranslatorModule onBack={() => setActiveModule(null)} onOpenQuickSwitcher={() => setSwitcherOpen(true)} />;
        case 'pdf':
          return <PdfStudyModule onBack={() => setActiveModule(null)} onOpenQuickSwitcher={() => setSwitcherOpen(true)} />;
        case 'voice':
          return <VoiceTeacherModule onBack={() => setActiveModule(null)} onOpenQuickSwitcher={() => setSwitcherOpen(true)} />;
        case 'planner':
          return <StudyPlannerModule onBack={() => setActiveModule(null)} onOpenQuickSwitcher={() => setSwitcherOpen(true)} />;
        case 'flashcards':
          return <FlashcardMakerModule onBack={() => setActiveModule(null)} onOpenQuickSwitcher={() => setSwitcherOpen(true)} />;
        case 'study-group':
          return (
            <StudyGroupModule
              initialJoinCode={pendingJoinGroupCode}
              onConsumedJoinCode={() => setPendingJoinGroupCode(null)}
              onBack={() => setActiveModule(null)}
              onOpenQuickSwitcher={() => setSwitcherOpen(true)}
            />
          );
        default:
          break;
      }
    }

    switch (activeTab) {
      case 'chat':
        return (
          <ChatTeacherModule
            initialQuestion={pendingHeroQuestion}
            onConsumedInitial={() => setPendingHeroQuestion(null)}
            onBack={() => switchMainTab('home')}
            onOpenQuickSwitcher={() => setSwitcherOpen(true)}
          />
        );
      case 'study':
        return (
          <StudyHubScreen
            onOpenModule={openModule}
            onOpenQuickSwitcher={() => setSwitcherOpen(true)}
          />
        );
      case 'progress':
        return <ProgressTrackerModule onOpenQuiz={() => openModule('quiz')} />;
      case 'profile':
        return <ProfileScreen />;
      case 'home':
      default:
        return (
          <HomeScreen
            onOpenModule={openModule}
            onAskFromHero={handleAskFromHero}
            onOpenStudyHub={() => switchMainTab('study')}
            onOpenProgress={() => switchMainTab('progress')}
            onOpenQuickSwitcher={() => setSwitcherOpen(true)}
            onOpenNotifications={() => setNotifOpen(true)}
          />
        );
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      <OfflineIndicator />

      {/* Desktop Responsive Sidebar (visible >= lg, full 1440px presence) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white/95 border-r border-[#DCE7FF] sticky top-0 h-screen p-5 justify-between z-30">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => switchMainTab('home')}
            className="flex items-center gap-2.5 text-left"
          >
            <GraduationCap3D className="w-10 h-10 shrink-0" />
            <div>
              <div className="text-xl font-extrabold tracking-tight text-[#0C1A3E] leading-none">
                Student <span className="text-[#1E62FF]">AI</span>
              </div>
              <p className="text-[11px] font-medium text-slate-500 mt-1">{t.tagline}</p>
            </div>
          </button>

          <nav aria-label="Main Navigation" className="space-y-1.5">
            {navItems.map((item) => {
              const isActive = !activeModule && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchMainTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all ${
                    isActive
                      ? 'bg-[#EEF4FF] text-[#1E62FF]'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-[#0C1A3E]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => setSwitcherOpen(true)}
            className="w-full rounded-2xl bg-[#F4F8FF] border border-[#DCE7FF] p-3.5 text-left hover:bg-[#EAF2FF] transition-colors"
          >
            <p className="text-[11px] font-semibold text-slate-500">Current Study Profile</p>
            <p className="text-sm font-extrabold text-[#0C1A3E] mt-0.5">
              {state.profile.studentClass} · {state.profile.board}
            </p>
            <p className="text-xs font-bold text-[#1E62FF]">{state.profile.answerLanguage}</p>
          </button>
          <PWAInstallButton />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <TopAppInstallBanner />
        <div className="flex-1 min-w-0">{renderBody()}</div>
      </div>

      {/* Mobile Fixed 5-Tab Bottom Navigation Bar (height 64px <= 15% cap) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E4EEFF] student-nav-shadow"
      >
        <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto px-1">
          {navItems.map((item) => {
            const isActive = !activeModule && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => switchMainTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors ${
                  isActive ? 'text-[#1E62FF]' : 'text-slate-500 hover:text-[#0C1A3E]'
                }`}
              >
                {item.icon}
                <span className={`text-[10px] leading-tight whitespace-nowrap ${isActive ? 'font-extrabold' : 'font-semibold'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <QuickSwitcherModal open={switcherOpen} onClose={() => setSwitcherOpen(false)} />
      <NotificationsDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        onOpenModule={openModule}
      />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <StudentProvider>
        <StudentAppShell />
      </StudentProvider>
    </AppErrorBoundary>
  );
}
