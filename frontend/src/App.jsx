import React, { useState, useEffect } from 'react';
import ProfileSetup from './components/profile/ProfileSetup';
import UnifiedDashboard from './components/dashboard/UnifiedDashboard';
import ResumeStudioPage from './components/resume/ResumeStudioPage';
import QuestionBank from './components/aptitude/QuestionBank';
import AptitudeQuiz from './components/aptitude/AptitudeQuiz';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import {
  LayoutDashboard,
  UserCheck,
  FileText,
  BrainCircuit,
  Mic,
  Briefcase,
  Settings,
  Search,
  Sparkles,
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  Zap,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';

function AppContent() {
  const [view, setView] = useState('dashboard'); // 'dashboard' | 'setup' | 'resume' | 'aptitude_bank' | 'aptitude_quiz'
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [candidateName, setCandidateName] = useState('Alex Morgan');

  const { theme, isDark, toggleTheme } = useTheme();

  // Sync candidate name from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('preppilot_candidate_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.fullName) setCandidateName(parsed.fullName);
      }
    } catch (e) {}
  }, [view]);

  // Quick navigation handler
  const handleNav = (targetView, sectionId = null) => {
    setView(targetView);
    setSidebarOpen(false);
    if (sectionId) {
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }
  };

  return (
    <div
      className={`min-h-screen flex flex-col font-sans transition-colors duration-200 ${
        isDark
          ? 'bg-[#0a0d14] text-slate-100 selection:bg-cyan-500/30 selection:text-cyan-200'
          : 'bg-[#f8fafc] text-slate-900 selection:bg-indigo-500/20 selection:text-indigo-900'
      }`}
    >
      {/* Top Banner / Mobile Header */}
      <div className="flex flex-1 relative">
        
        {/* ========================================================================= */}
        {/* LEFT SIDEBAR (Matching Reference UI with Theme Adaptation)                */}
        {/* ========================================================================= */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 w-64 border-r flex flex-col justify-between transition-all duration-300 ease-in-out lg:translate-x-0 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          } ${
            isDark
              ? 'bg-[#0d111d] border-slate-800/80'
              : 'bg-white border-slate-200 shadow-sm'
          }`}
        >
          {/* Top Logo Section */}
          <div>
            <div
              className={`h-16 px-6 flex items-center justify-between border-b ${
                isDark ? 'border-slate-800/80' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center gap-3 cursor-pointer" onClick={() => handleNav('dashboard')}>
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/20">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <div>
                  <span className={`font-extrabold text-base tracking-tight flex items-center gap-1.5 ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}>
                    Prep-Pilot <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-500 border border-cyan-500/30">AI</span>
                  </span>
                  <p className={`text-[10px] font-medium ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
                    Placement Copilot
                  </p>
                </div>
              </div>

              {/* Close button for mobile */}
              <button
                onClick={() => setSidebarOpen(false)}
                className={`lg:hidden p-1.5 rounded-lg transition ${
                  isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation Menu */}
            <nav className="p-4 space-y-1.5">
              <div className={`text-[10px] font-bold uppercase tracking-wider px-3 mb-2 ${
                isDark ? 'text-slate-500' : 'text-slate-400'
              }`}>
                Main Menu
              </div>

              {/* Dashboard */}
              <button
                onClick={() => handleNav('dashboard')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  view === 'dashboard'
                    ? isDark
                      ? 'bg-gradient-to-r from-cyan-500/15 to-indigo-500/15 text-cyan-400 border border-cyan-500/30 shadow-sm'
                      : 'bg-gradient-to-r from-cyan-50 to-indigo-50 text-indigo-700 border border-indigo-200 shadow-xs font-bold'
                    : isDark
                      ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <LayoutDashboard className={`w-4 h-4 ${
                    view === 'dashboard'
                      ? isDark ? 'text-cyan-400' : 'text-indigo-600'
                      : isDark ? 'text-slate-400' : 'text-slate-500'
                  }`} />
                  <span>Dashboard</span>
                </div>
                {view === 'dashboard' && (
                  <span className={`w-1.5 h-1.5 rounded-full ${isDark ? 'bg-cyan-400 shadow-sm shadow-cyan-400' : 'bg-indigo-600'}`}></span>
                )}
              </button>

              {/* Profile Setup */}
              <button
                onClick={() => handleNav('setup')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  view === 'setup'
                    ? isDark
                      ? 'bg-gradient-to-r from-cyan-500/15 to-indigo-500/15 text-cyan-400 border border-cyan-500/30 shadow-sm'
                      : 'bg-gradient-to-r from-cyan-50 to-indigo-50 text-indigo-700 border border-indigo-200 shadow-xs font-bold'
                    : isDark
                      ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <UserCheck className={`w-4 h-4 ${
                    view === 'setup'
                      ? isDark ? 'text-cyan-400' : 'text-indigo-600'
                      : isDark ? 'text-slate-400' : 'text-slate-500'
                  }`} />
                  <span>Profile Setup</span>
                </div>
                <span className={`text-[10px] px-1.5 py-0.5 rounded border ${
                  isDark ? 'bg-slate-800 text-slate-400 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}>
                  Shared JD
                </span>
              </button>

              {/* Resume Analysis */}
              <button
                onClick={() => handleNav('resume')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  view === 'resume'
                    ? isDark
                      ? 'bg-gradient-to-r from-cyan-500/15 to-indigo-500/15 text-cyan-400 border border-cyan-500/30 shadow-sm'
                      : 'bg-gradient-to-r from-cyan-50 to-indigo-50 text-indigo-700 border border-indigo-200 shadow-xs font-bold'
                    : isDark
                      ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <FileText className={`w-4 h-4 ${
                    view === 'resume'
                      ? isDark ? 'text-cyan-400' : 'text-indigo-600'
                      : 'text-blue-500'
                  }`} />
                  <span>Resume Analysis</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={`text-[10px] font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>88%</span>
                  {view === 'resume' && (
                    <span className={`w-1.5 h-1.5 rounded-full ${isDark ? 'bg-cyan-400 shadow-sm shadow-cyan-400' : 'bg-indigo-600'}`}></span>
                  )}
                </div>
              </button>

              {/* Aptitude Question Bank */}
              <button
                onClick={() => handleNav('aptitude_bank')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  view === 'aptitude_bank' || view === 'aptitude_quiz'
                    ? isDark
                      ? 'bg-gradient-to-r from-cyan-500/15 to-indigo-500/15 text-cyan-400 border border-cyan-500/30 shadow-sm'
                      : 'bg-gradient-to-r from-cyan-50 to-indigo-50 text-indigo-700 border border-indigo-200 shadow-xs font-bold'
                    : isDark
                      ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <BrainCircuit className={`w-4 h-4 ${
                    view === 'aptitude_bank' || view === 'aptitude_quiz'
                      ? isDark ? 'text-cyan-400' : 'text-indigo-600'
                      : 'text-emerald-500'
                  }`} />
                  <span>Aptitude Bank</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={`text-[10px] font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>Q-Bank</span>
                  {(view === 'aptitude_bank' || view === 'aptitude_quiz') && (
                    <span className={`w-1.5 h-1.5 rounded-full ${isDark ? 'bg-cyan-400 shadow-sm shadow-cyan-400' : 'bg-indigo-600'}`}></span>
                  )}
                </div>
              </button>

              {/* Mock Interview */}
              <button
                onClick={() => handleNav('dashboard')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  isDark
                    ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Mic className="w-4 h-4 text-purple-500" />
                  <span>Mock Interview</span>
                </div>
                <span className={`text-[10px] font-bold ${isDark ? 'text-purple-400' : 'text-purple-600'}`}>AI Active</span>
              </button>

              {/* Career Roadmap */}
              <button
                onClick={() => handleNav('setup')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  isDark
                    ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Briefcase className="w-4 h-4 text-amber-500" />
                  <span>Target Role & JD</span>
                </div>
              </button>

              {/* Settings / Theme Switcher in Sidebar */}
              <button
                onClick={toggleTheme}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  isDark
                    ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  {isDark ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4 text-indigo-600" />
                  )}
                  <span>Appearance</span>
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition ${
                    isDark
                      ? 'bg-slate-800 text-cyan-400 border-slate-700'
                      : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  }`}
                >
                  {isDark ? 'Dark Mode' : 'Light Mode'}
                </span>
              </button>
            </nav>
          </div>

          {/* Bottom Card: Pro Plan Upgrade */}
          <div
            className={`p-4 m-3 rounded-2xl border relative overflow-hidden shadow-xl transition ${
              isDark
                ? 'bg-gradient-to-b from-[#131b2e] to-[#0f1524] border-indigo-500/20 text-slate-100'
                : 'bg-gradient-to-b from-indigo-50/70 to-white border-indigo-100 text-slate-900 shadow-sm'
            }`}
          >
            <div className="flex items-center gap-2 mb-2">
              <div className={`p-1.5 rounded-lg border ${
                isDark ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' : 'bg-indigo-100 text-indigo-700 border-indigo-200'
              }`}>
                <Zap className="w-4 h-4 text-cyan-500" />
              </div>
              <span className={`text-xs font-bold tracking-wide ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Placement Pro
              </span>
            </div>
            <p className={`text-[11px] leading-relaxed mb-3 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Unlock unlimited AI mock interviews and deep ATS system design feedback.
            </p>
            <button
              onClick={() => handleNav('setup')}
              className="w-full py-2 bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white text-xs font-bold rounded-xl shadow-md shadow-cyan-500/20 transition duration-150 text-center"
            >
              Upgrade Now
            </button>
          </div>

        </aside>

        {/* Backdrop for mobile */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/60 z-30 lg:hidden backdrop-blur-sm"
          ></div>
        )}

        {/* ========================================================================= */}
        {/* MAIN APPLICATION CONTAINER (Offset for Left Sidebar)                     */}
        {/* ========================================================================= */}
        <div className="flex-1 flex flex-col min-w-0 lg:pl-64">

          {/* TOP NAVBAR (Matching Reference: Search, Theme Toggle, AI Assistant, Avatar) */}
          <header
            className={`h-16 px-4 sm:px-8 border-b backdrop-blur sticky top-0 z-30 flex items-center justify-between gap-4 transition-colors duration-200 ${
              isDark
                ? 'border-slate-800/80 bg-[#0d111d]/90'
                : 'border-slate-200 bg-white/95 shadow-xs'
            }`}
          >
            
            {/* Mobile Hamburger & Search Bar */}
            <div className="flex items-center gap-3 flex-1 max-w-lg">
              <button
                onClick={() => setSidebarOpen(true)}
                className={`lg:hidden p-2 rounded-xl transition ${
                  isDark
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Search Input with ⌘ K Shortcut */}
              <div className="relative flex-1">
                <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${
                  isDark ? 'text-slate-500' : 'text-slate-400'
                }`} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search anything..."
                  className={`w-full border rounded-xl pl-9 pr-14 py-2 text-xs focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition ${
                    isDark
                      ? 'bg-[#111625] border-slate-800/90 text-slate-200 placeholder-slate-500'
                      : 'bg-slate-100/90 border-slate-200 text-slate-900 placeholder-slate-400'
                  }`}
                />
                <span
                  className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono border px-1.5 py-0.5 rounded pointer-events-none ${
                    isDark
                      ? 'text-slate-500 border-slate-700/80 bg-slate-800/60'
                      : 'text-slate-500 border-slate-300 bg-white shadow-2xs'
                  }`}
                >
                  ⌘ K
                </span>
              </div>
            </div>

            {/* Right Actions: Theme Toggle, AI Assistant, Notification, User Avatar */}
            <div className="flex items-center gap-2 sm:gap-3">
              
              {/* THEME TOGGLE BUTTON (Clear interactive toggle in Top Bar) */}
              <button
                onClick={toggleTheme}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition duration-150 shadow-xs ${
                  isDark
                    ? 'bg-slate-800/80 hover:bg-slate-700/80 text-amber-300 border-slate-700/80'
                    : 'bg-slate-100 hover:bg-slate-200 text-indigo-900 border-slate-200'
                }`}
                title={`Switch to ${isDark ? 'Light' : 'Dark'} theme`}
                aria-label="Toggle dark/light theme"
              >
                {isDark ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span className="hidden sm:inline font-bold">Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-indigo-600" />
                    <span className="hidden sm:inline font-bold">Dark</span>
                  </>
                )}
              </button>

              {/* AI Assistant Pill Button */}
              <button
                onClick={() => setAiAssistantOpen(!aiAssistantOpen)}
                className={`px-3 py-1.5 border rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shadow-sm ${
                  isDark
                    ? 'bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border-cyan-500/30'
                    : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-300'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
                <span className="hidden sm:inline">AI Assistant</span>
              </button>

              {/* Notification Bell */}
              <button
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className={`p-2 rounded-xl border transition relative ${
                  isDark
                    ? 'text-slate-400 hover:text-white bg-slate-800/40 hover:bg-slate-800 border-slate-800'
                    : 'text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border-slate-200'
                }`}
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                <span className="w-2 h-2 rounded-full bg-cyan-400 absolute top-1.5 right-1.5 shadow-sm shadow-cyan-400"></span>
              </button>

              {/* Candidate Avatar Pill */}
              <button
                onClick={() => handleNav('setup')}
                className={`flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-xl border transition ${
                  isDark
                    ? 'bg-slate-800/40 hover:bg-slate-800 border-slate-800'
                    : 'bg-slate-100 hover:bg-slate-200 border-slate-200'
                }`}
              >
                <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white font-bold text-xs shadow">
                  {candidateName ? candidateName.charAt(0) : 'U'}
                </div>
                <span className={`text-xs font-semibold hidden md:inline truncate max-w-[90px] ${
                  isDark ? 'text-slate-200' : 'text-slate-800'
                }`}>
                  {candidateName.split(' ')[0]}
                </span>
              </button>

            </div>
          </header>

          {/* AI Assistant Flyout Modal / Drawer */}
          {aiAssistantOpen && (
            <div
              className={`mx-4 mt-4 p-4 rounded-2xl border shadow-2xl text-xs space-y-2 relative transition ${
                isDark
                  ? 'bg-[#111625] border-cyan-500/40 text-slate-300'
                  : 'bg-white border-cyan-200 text-slate-700'
              }`}
            >
              <div className="flex justify-between items-center text-cyan-500 font-bold">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Prep-Pilot AI Assistant Online
                </span>
                <button
                  onClick={() => setAiAssistantOpen(false)}
                  className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className={isDark ? 'text-slate-300' : 'text-slate-600'}>
                &ldquo;Hello {candidateName}! Your profile is aligned with Software Engineer roles. I recommend running the Resume Analysis to verify your system design keywords against the latest Job Description.&rdquo;
              </p>
              <div className="pt-2 flex gap-2">
                <button
                  onClick={() => {
                    setAiAssistantOpen(false);
                    handleNav('resume');
                  }}
                  className="px-3 py-1 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold"
                >
                  Open Resume Analysis
                </button>
                <button
                  onClick={() => {
                    setAiAssistantOpen(false);
                    handleNav('setup');
                  }}
                  className={`px-3 py-1 rounded-lg text-xs transition ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  Edit Profile & JD
                </button>
              </div>
            </div>
          )}

          {/* Notifications Dropdown Modal */}
          {notificationsOpen && (
            <div
              className={`mx-4 mt-4 p-4 rounded-2xl border shadow-2xl text-xs space-y-3 relative transition ${
                isDark
                  ? 'bg-[#111625] border-slate-800 text-slate-300'
                  : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              <div
                className={`flex justify-between items-center font-bold border-b pb-2 ${
                  isDark ? 'text-slate-200 border-slate-800' : 'text-slate-900 border-slate-200'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-cyan-500" /> Recent Placement Alerts
                </span>
                <button
                  onClick={() => setNotificationsOpen(false)}
                  className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2">
                <div
                  onClick={() => {
                    setNotificationsOpen(false);
                    handleNav('resume');
                  }}
                  className={`p-2 rounded-lg flex items-start gap-2 cursor-pointer transition ${
                    isDark ? 'bg-[#0a0d14] hover:bg-slate-800/50' : 'bg-slate-50 hover:bg-slate-100'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <div className={`font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>Resume ATS Scanned</div>
                    <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      Achieved 88% alignment against target JD. Click to view studio report.
                    </div>
                  </div>
                </div>
                <div
                  className={`p-2 rounded-lg flex items-start gap-2 ${
                    isDark ? 'bg-[#0a0d14]' : 'bg-slate-50'
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
                  <div>
                    <div className={`font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>AI Suggestion Ready</div>
                    <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      Verbal reasoning practice recommended before interview.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Main Content Area */}
          <main className="flex-1 pb-16">
            {view === 'setup' ? (
              <ProfileSetup
                onProfileComplete={() => setView('dashboard')}
                onCancel={() => setView('dashboard')}
              />
            ) : view === 'resume' ? (
              <ResumeStudioPage
                sessionId={1}
                onGoToSetup={() => setView('setup')}
                onNavigate={handleNav}
              />
            ) : view === 'aptitude_bank' ? (
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
                <QuestionBank
                  onStartQuiz={() => handleNav('aptitude_quiz')}
                />
              </div>
            ) : view === 'aptitude_quiz' ? (
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
                <AptitudeQuiz
                  sessionId={1}
                  onBackToBank={() => handleNav('aptitude_bank')}
                  onQuizCompleted={() => handleNav('dashboard')}
                />
              </div>
            ) : (
              <UnifiedDashboard
                sessionId={1}
                onResetProfile={() => setView('setup')}
                onOpenAptitudeBank={() => handleNav('aptitude_bank')}
                onOpenAptitudeQuiz={() => handleNav('aptitude_quiz')}
              />
            )}
          </main>

          {/* Modern Footer */}
          <footer
            className={`border-t py-5 px-6 text-center text-xs flex flex-col sm:flex-row items-center justify-between gap-2 transition-colors duration-200 ${
              isDark
                ? 'border-slate-800/80 text-slate-500 bg-[#0d111d]/50'
                : 'border-slate-200 text-slate-500 bg-white'
            }`}
          >
            <div>
              Prep-Pilot Placement Preparation Platform • Member 2 Frontend Edition
            </div>
            <div className={`flex items-center gap-4 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              <button onClick={() => handleNav('dashboard')} className="hover:text-cyan-500 transition">
                Dashboard
              </button>
              <span>•</span>
              <button onClick={() => handleNav('aptitude_bank')} className="hover:text-cyan-500 transition">
                Aptitude Bank
              </button>
              <span>•</span>
              <button onClick={() => handleNav('resume')} className="hover:text-cyan-500 transition">
                Resume Studio
              </button>
              <span>•</span>
              <button onClick={() => handleNav('setup')} className="hover:text-cyan-500 transition">
                Profile Setup
              </button>
              <span>•</span>
              <span className="text-emerald-500 flex items-center gap-1 font-mono text-[11px]">
                <ShieldCheck className="w-3.5 h-3.5" /> Systems Operational
              </span>
            </div>
          </footer>

        </div>

      </div>

    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}
