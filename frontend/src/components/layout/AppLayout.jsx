import React, { useState, useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { VIEW_PATHS, pathToView } from '../../constants/routes';
import {
  LayoutDashboard,
  UserCheck,
  FileText,
  BrainCircuit,
  BarChart3,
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
  CheckCircle2,
  LogOut,
} from 'lucide-react';

export default function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { theme, isDark, toggleTheme } = useTheme();

  const view = pathToView(location.pathname);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [candidateName, setCandidateName] = useState(user?.full_name || 'Alex Morgan');

  // Sync candidate name from user or localStorage
  useEffect(() => {
    if (user?.full_name) {
      setCandidateName(user.full_name);
      return;
    }
    try {
      const saved = localStorage.getItem('preppilot_candidate_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.fullName) setCandidateName(parsed.fullName);
      }
    } catch (e) {}
  }, [user, location.pathname]);

  const handleNav = (targetView, sectionId = null) => {
    const targetPath = VIEW_PATHS[targetView] || (targetView.startsWith('/') ? targetView : VIEW_PATHS.dashboard);
    navigate(targetPath);
    setSidebarOpen(false);
    if (sectionId) {
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div
      className={`min-h-screen flex flex-col font-sans transition-colors duration-200 ${
        isDark
          ? 'bg-[#0a0d14] text-slate-100 selection:bg-cyan-500/30 selection:text-cyan-200'
          : 'bg-[#f8fafc] text-slate-900 selection:bg-indigo-500/20 selection:text-indigo-900'
      }`}
    >
      <div className="flex flex-1 relative">

        {/* LEFT SIDEBAR */}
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
                  <span
                    className={`font-extrabold text-base tracking-tight flex items-center gap-1.5 ${
                      isDark ? 'text-white' : 'text-slate-900'
                    }`}
                  >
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
                  isDark
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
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
                  {view === 'resume' && (
                    <span className={`w-1.5 h-1.5 rounded-full ${isDark ? 'bg-cyan-400 shadow-sm shadow-cyan-400' : 'bg-indigo-600'}`}></span>
                  )}
                </div>
              </button>

              {/* Aptitude */}
              <button
                onClick={() => handleNav('aptitude')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  view === 'aptitude' || view === 'aptitude_bank' || view === 'aptitude_quiz' || view === 'aptitude_report'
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
                    view === 'aptitude' || view === 'aptitude_bank' || view === 'aptitude_quiz' || view === 'aptitude_report'
                      ? isDark ? 'text-cyan-400' : 'text-indigo-600'
                      : 'text-emerald-500'
                  }`} />
                  <span>Aptitude</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {(view === 'aptitude' || view === 'aptitude_bank' || view === 'aptitude_quiz' || view === 'aptitude_report') && (
                    <span className={`w-1.5 h-1.5 rounded-full ${isDark ? 'bg-cyan-400 shadow-sm shadow-cyan-400' : 'bg-indigo-600'}`}></span>
                  )}
                </div>
              </button>

              {/* Mock Interview */}
              <button
                onClick={() => handleNav('interview')}
                aria-current={view === 'interview' ? 'page' : undefined}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  view === 'interview'
                    ? isDark
                      ? 'bg-gradient-to-r from-cyan-500/15 to-indigo-500/15 text-cyan-400 border border-cyan-500/30 shadow-sm'
                      : 'bg-gradient-to-r from-cyan-50 to-indigo-50 text-indigo-700 border border-indigo-200 shadow-xs font-bold'
                    : isDark
                      ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Mic className={`w-4 h-4 ${
                    view === 'interview'
                      ? isDark ? 'text-cyan-400' : 'text-indigo-600'
                      : 'text-purple-500'
                  }`} />
                  <span>Mock Interview</span>
                </div>
                <span className={`text-[10px] font-bold ${isDark ? 'text-purple-400' : 'text-purple-600'}`}>AI Active</span>
              </button>

              {/* Voice & Camera Test (Person 3 standalone) */}
              <button
                onClick={() => handleNav('voice_test')}
                aria-current={view === 'voice_test' ? 'page' : undefined}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  view === 'voice_test'
                    ? isDark
                      ? 'bg-gradient-to-r from-cyan-500/15 to-indigo-500/15 text-cyan-400 border border-cyan-500/30 shadow-sm'
                      : 'bg-gradient-to-r from-cyan-50 to-indigo-50 text-indigo-700 border border-indigo-200 shadow-xs font-bold'
                    : isDark
                      ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Mic className={`w-4 h-4 ${
                    view === 'voice_test'
                      ? isDark ? 'text-cyan-400' : 'text-indigo-600'
                      : 'text-cyan-500'
                  }`} />
                  <span>Voice Test</span>
                </div>
                <span className={`text-[10px] font-bold ${isDark ? 'text-cyan-400' : 'text-cyan-600'}`}>M3</span>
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
            </nav>
          </div>

          {/* Bottom Readiness Meter */}
          <div className="p-4 border-t border-slate-800/60">
            <div className={`p-3.5 rounded-2xl border transition-all ${
              isDark
                ? 'bg-gradient-to-b from-[#131929] to-[#0a0d14] border-slate-800 text-slate-300'
                : 'bg-gradient-to-b from-indigo-50/50 to-white border-slate-200 text-slate-700'
            }`}>
              <div className="flex items-center justify-between text-xs font-semibold mb-2">
                <span className="flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-cyan-400" /> Placement Readiness
                </span>
                <span className="font-mono text-cyan-400 font-bold">78%</span>
              </div>
              <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div className="bg-gradient-to-r from-cyan-500 to-indigo-500 h-1.5 rounded-full" style={{ width: '78%' }}></div>
              </div>
              <p className="text-[10px] text-slate-500 mt-2">
                Complete Aptitude practice to reach 85% benchmark
              </p>
            </div>
          </div>
        </aside>

        {/* Backdrop for mobile sidebar */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs z-30 lg:hidden"
          />
        )}

        {/* RIGHT MAIN CONTAINER */}
        <div className="flex-1 flex flex-col min-w-0 lg:pl-64">

          {/* TOP NAVBAR / HEADER */}
          <header
            className={`h-16 border-b flex items-center justify-between px-4 sm:px-8 sticky top-0 z-20 backdrop-blur-md transition-colors duration-200 ${
              isDark
                ? 'bg-[#0a0d14]/80 border-slate-800/80 text-white'
                : 'bg-white/80 border-slate-200 text-slate-900 shadow-xs'
            }`}
          >
            {/* Left: Mobile hamburger & search */}
            <div className="flex items-center gap-4 flex-1">
              <button
                onClick={() => setSidebarOpen(true)}
                className={`lg:hidden p-2 rounded-xl border transition ${
                  isDark
                    ? 'border-slate-800 hover:bg-slate-800 text-slate-400'
                    : 'border-slate-200 hover:bg-slate-100 text-slate-600'
                }`}
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="relative max-w-md w-full hidden sm:block">
                <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${
                  isDark ? 'text-slate-500' : 'text-slate-400'
                }`} />
                <input
                  type="text"
                  placeholder="Search questions, skills, keywords..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`w-full pl-10 pr-4 py-2 text-xs rounded-xl border transition focus:outline-none focus:ring-2 focus:ring-cyan-500/20 ${
                    isDark
                      ? 'bg-[#0f1422] border-slate-800/80 text-white placeholder-slate-500 focus:border-cyan-500/50'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-indigo-500/50'
                  }`}
                />
              </div>
            </div>

            {/* Right: Actions, AI Copilot, Theme toggle, Profile, Logout */}
            <div className="flex items-center gap-2.5 sm:gap-3">
              {/* AI Copilot shortcut button */}
              <button
                onClick={() => setAiAssistantOpen(!aiAssistantOpen)}
                className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500/10 to-indigo-500/10 hover:from-cyan-500/20 hover:to-indigo-500/20 border border-cyan-500/30 text-cyan-400 text-xs font-semibold shadow-xs transition"
              >
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>AI Copilot</span>
              </button>

              {/* Notifications */}
              <button
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className={`p-2 rounded-xl border relative transition ${
                  isDark
                    ? 'border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white'
                    : 'border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                <Bell className="w-4 h-4" />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-cyan-500 shadow-sm shadow-cyan-500"></span>
              </button>

              {/* Theme Toggle Button */}
              <button
                onClick={toggleTheme}
                className={`p-2 rounded-xl border transition ${
                  isDark
                    ? 'border-slate-800 hover:bg-slate-800 text-amber-400 hover:text-amber-300'
                    : 'border-slate-200 hover:bg-slate-100 text-indigo-600 hover:text-indigo-700'
                }`}
                title={`Switch to ${isDark ? 'Light' : 'Dark'} Mode`}
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <div className={`h-6 w-px mx-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

              {/* User Profile Pill */}
              <button
                onClick={() => handleNav('setup')}
                className={`flex items-center gap-2.5 p-1 sm:px-2.5 sm:py-1 rounded-xl border transition ${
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

              {/* Logout Button */}
              <button
                onClick={handleLogout}
                className={`p-2 rounded-xl border transition ${
                  isDark
                    ? 'text-slate-400 hover:text-white bg-slate-800/40 hover:bg-slate-800 border-slate-800'
                    : 'text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border-slate-200'
                }`}
                title="Log out"
                aria-label="Log out"
              >
                <LogOut className="w-4 h-4" />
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
            <Outlet context={{ handleNav }} />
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
              <button onClick={() => handleNav('aptitude')} className="hover:text-cyan-500 transition">
                Aptitude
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
