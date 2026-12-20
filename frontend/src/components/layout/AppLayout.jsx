import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useDashboard } from '../../hooks/useDashboard';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { VIEW_PATHS, pathToView, reportBackPath } from '../../constants/routes';
import {
  LayoutDashboard,
  UserCheck,
  FileText,
  BrainCircuit,
  Mic,
  Users,
  Search,
  Sparkles,
  Bell,
  BellOff,
  Sun,
  Moon,
  Menu,
  X,
  Zap,
  LogOut,
  CalendarClock,
} from 'lucide-react';

const SLOTS_PATH = '/interview/human/slots';

// Sidebar item used for the Live Interview group (violet accent, left active bar, icon tile).
function LiveNavItem({ label, icon: Icon, active, onClick }) {
  const { isDark } = useTheme();
  return (
    <button
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`group relative w-full flex items-center gap-3 rounded-xl border px-3 py-2 text-xs font-semibold transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
        active
          ? isDark
            ? 'border-violet-500/30 bg-violet-500/15 text-violet-200 shadow-sm'
            : 'border-violet-200 bg-violet-50 font-bold text-violet-800 shadow-sm'
          : isDark
            ? 'border-transparent text-slate-400 hover:border-slate-700/60 hover:bg-slate-800/60 hover:text-slate-100'
            : 'border-transparent text-slate-600 hover:border-violet-100 hover:bg-violet-50/70 hover:text-violet-800'
      }`}
    >
      {active && (
        <span aria-hidden="true" className={`absolute left-0 top-2 bottom-2 w-1 rounded-r-full ${isDark ? 'bg-violet-400' : 'bg-violet-600'}`} />
      )}
      <span
        aria-hidden="true"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
          active
            ? 'bg-violet-600 text-white shadow-sm shadow-violet-500/30'
            : isDark
              ? 'bg-slate-800 text-violet-300 group-hover:bg-violet-500/20'
              : 'bg-violet-100 text-violet-600 group-hover:bg-violet-200'
        }`}
      >
        <Icon className="h-3.5 w-3.5" />
      </span>
      <span className="truncate">{label}</span>
    </button>
  );
}

function HeaderDropdown({ label, icon: Icon, buttonClass, open, toggle, close, variant, children }) {
  const { isDark } = useTheme();
  const anchor = useRef(null);
  const trigger = useRef(null);
  const panel = useRef(null);

  // Keep the right edge anchored unless the panel would cross the viewport gutter.
  useLayoutEffect(() => {
    if (!open) return;
    function position() {
      const right = anchor.current.getBoundingClientRect().right;
      const shift = Math.max(0, panel.current.offsetWidth + 8 - right);
      panel.current.style.right = `-${shift}px`;
    }
    position();
    window.addEventListener('resize', position);
    return () => window.removeEventListener('resize', position);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!anchor.current.contains(event.target)) close();
    }
    function escape(event) {
      if (event.key === 'Escape') {
        close();
        trigger.current.focus();
      }
    }
    document.addEventListener('click', outside, true);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('click', outside, true);
      document.removeEventListener('keydown', escape);
    };
  }, [open, close]);

  return (
    <div className="relative" ref={anchor}>
      <button ref={trigger} aria-label={label} aria-expanded={open} onClick={toggle} className={buttonClass}>
        <Icon className="w-4 h-4" />
        {Icon === Sparkles && <span className="hidden md:inline">{label}</span>}
      </button>
      {open && variant === 'notifications' && (
        <section ref={panel} aria-label={label}
          className={`absolute top-full right-0 z-50 mt-2 w-80 max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl border shadow-xl text-xs ${
            isDark ? 'bg-[#111625] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
          }`}>
          <div className={`flex items-center justify-between gap-3 border-b px-4 py-3 ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
            <div className="flex items-center gap-2.5">
              <span aria-hidden="true" className={`flex h-8 w-8 items-center justify-center rounded-lg ${isDark ? 'bg-violet-500/15 text-violet-300' : 'bg-violet-100 text-violet-600'}`}>
                <Icon className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-bold">{label}</h2>
            </div>
            <button
              aria-label={`Close ${label}`}
              onClick={() => { close(); trigger.current.focus(); }}
              className={`rounded-lg p-1.5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${isDark ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'}`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="px-4 py-3">{children}</div>
        </section>
      )}
      {open && variant !== 'notifications' && (
        <section ref={panel} aria-label={label}
          className={`absolute top-full right-0 z-50 mt-2 w-80 max-w-[calc(100vw-1rem)] rounded-2xl border p-4 shadow-xl text-xs space-y-3 ${
            isDark ? 'bg-[#111625] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
          }`}>
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm">{label}</h2>
            <button aria-label={`Close ${label}`} onClick={() => { close(); trigger.current.focus(); }}>
              <X className="w-4 h-4" />
            </button>
          </div>
          {children}
        </section>
      )}
    </div>
  );
}

export default function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, sessionId } = useAuth();
  const dashboard = useDashboard(sessionId, location.key);
  const { isDark, toggleTheme } = useTheme();

  const isReport = /^\/interview\/report(?:\/|$)/.test(location.pathname);
  const view = pathToView(isReport ? reportBackPath(location) : location.pathname);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [openPanel, setOpenPanel] = useState(null);
  const closePanel = React.useCallback(() => setOpenPanel(null), []);
  useEffect(closePanel, [location, closePanel]);
  const candidateName = user?.full_name?.trim() || 'User';

  const handleNav = (targetView, sectionId = null) => {
    const targetPath = VIEW_PATHS[targetView] || (targetView.startsWith('/') ? targetView : VIEW_PATHS.dashboard);
    closePanel();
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
                aria-current={view === 'dashboard' ? 'page' : undefined}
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
              </button>

              {/* Live Interview (Module 4: Human Interview) */}
              <LiveNavItem
                label="Live Interview"
                icon={Users}
                active={view === 'human_interview' && location.pathname !== SLOTS_PATH}
                onClick={() => handleNav('human_interview')}
              />

              {/* Interviewer Slots (Module 4, Person 2) */}
              <LiveNavItem
                label="Interviewer Slots"
                icon={CalendarClock}
                active={location.pathname === SLOTS_PATH}
                onClick={() => handleNav(SLOTS_PATH)}
              />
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
                {dashboard.score != null && (
                  <span className="font-mono text-cyan-400 font-bold">{dashboard.readiness}</span>
                )}
              </div>
              {dashboard.score == null ? (
                <p className="text-xs">{dashboard.readiness}</p>
              ) : (
                <div role="progressbar" aria-label="Placement Readiness" aria-valuenow={dashboard.score}
                  className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-gradient-to-r from-cyan-500 to-indigo-500 h-1.5 rounded-full"
                    style={{ width: dashboard.readiness }} />
                </div>
              )}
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
            <div className="flex items-center gap-4 flex-1 min-w-0">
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
            <div className="flex items-center gap-1 sm:gap-3">
              <HeaderDropdown
                label="AI Copilot"
                icon={Sparkles}
                open={openPanel === 'copilot'}
                toggle={() => setOpenPanel(openPanel === 'copilot' ? null : 'copilot')}
                close={closePanel}
                buttonClass="flex items-center gap-2 p-2 md:px-3 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-500 text-xs font-semibold"
              >
                <p>Not available yet</p>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => handleNav('resume')} className="px-3 py-2 bg-cyan-700 hover:bg-cyan-600 text-white rounded-lg font-semibold">
                    Open Resume Analysis
                  </button>
                  <button onClick={() => handleNav('setup')} className="px-3 py-2 rounded-lg bg-slate-400/10 hover:bg-slate-400/20">
                    Edit Profile &amp; JD
                  </button>
                </div>
              </HeaderDropdown>
              <HeaderDropdown
                label="Notifications"
                icon={Bell}
                variant="notifications"
                open={openPanel === 'notifications'}
                toggle={() => setOpenPanel(openPanel === 'notifications' ? null : 'notifications')}
                close={closePanel}
                buttonClass={`p-2 rounded-xl border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                  isDark
                    ? 'border-slate-800 hover:bg-violet-500/10 hover:border-violet-500/40 text-slate-400 hover:text-violet-200'
                    : 'border-slate-200 hover:bg-violet-50 hover:border-violet-200 text-slate-600 hover:text-violet-700'
                }`}
              >
                <div className="flex flex-col items-center py-5 text-center">
                  <span aria-hidden="true" className={`mb-3 flex h-11 w-11 items-center justify-center rounded-2xl ${isDark ? 'bg-slate-800 text-violet-300' : 'bg-violet-50 text-violet-500'}`}>
                    <BellOff className="h-5 w-5" />
                  </span>
                  <p className="text-sm font-semibold">No notifications yet</p>
                  <p className={`mt-1 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>You&apos;re all caught up.</p>
                </div>
              </HeaderDropdown>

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
                  {candidateName.charAt(0)}
                </div>
                <span className={`text-xs font-semibold hidden md:inline truncate max-w-[90px] ${
                  isDark ? 'text-slate-200' : 'text-slate-800'
                }`}>
                  {candidateName}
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

          {/* Main Content Area */}
          <main className="flex-1 pb-16">
            <Outlet context={{ handleNav, dashboard }} />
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
            </div>
          </footer>

        </div>

      </div>

    </div>
  );
}
