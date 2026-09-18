import React, { useState, useEffect } from 'react';
import ProfileSetup from './components/profile/ProfileSetup';
import UnifiedDashboard from './components/dashboard/UnifiedDashboard';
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
  Award,
  ChevronRight,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';

export default function App() {
  const [view, setView] = useState('dashboard'); // 'dashboard' | 'setup'
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [candidateName, setCandidateName] = useState('Alex Morgan');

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
    <div className="min-h-screen bg-[#0a0d14] text-slate-100 flex flex-col font-sans selection:bg-cyan-500/30 selection:text-cyan-200">
      
      {/* Top Banner / Mobile Header */}
      <div className="flex flex-1 relative">
        
        {/* ========================================================================= */}
        {/* LEFT SIDEBAR (Matching Reference UI)                                      */}
        {/* ========================================================================= */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#0d111d] border-r border-slate-800/80 flex flex-col justify-between transition-transform duration-300 ease-in-out lg:translate-x-0 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Top Logo Section */}
          <div>
            <div className="h-16 px-6 flex items-center justify-between border-b border-slate-800/80">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/20">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <div>
                  <span className="font-extrabold text-base tracking-tight text-white flex items-center gap-1.5">
                    Prep-Pilot <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">AI</span>
                  </span>
                  <p className="text-[10px] text-slate-500 font-medium">Placement Copilot</p>
                </div>
              </div>

              {/* Close button for mobile */}
              <button
                onClick={() => setSidebarOpen(false)}
                className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation Menu */}
            <nav className="p-4 space-y-1.5">
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-3 mb-2">
                Main Menu
              </div>

              {/* Dashboard */}
              <button
                onClick={() => handleNav('dashboard')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  view === 'dashboard'
                    ? 'bg-gradient-to-r from-cyan-500/15 to-indigo-500/15 text-cyan-400 border border-cyan-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <LayoutDashboard className={`w-4 h-4 ${view === 'dashboard' ? 'text-cyan-400' : 'text-slate-400'}`} />
                  <span>Dashboard</span>
                </div>
                {view === 'dashboard' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400"></span>
                )}
              </button>

              {/* Profile Setup */}
              <button
                onClick={() => handleNav('setup')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  view === 'setup'
                    ? 'bg-gradient-to-r from-cyan-500/15 to-indigo-500/15 text-cyan-400 border border-cyan-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <UserCheck className={`w-4 h-4 ${view === 'setup' ? 'text-cyan-400' : 'text-slate-400'}`} />
                  <span>Profile Setup</span>
                </div>
                <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded border border-slate-700">
                  Shared JD
                </span>
              </button>

              {/* Resume Analysis */}
              <button
                onClick={() => handleNav('dashboard')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-all duration-150"
              >
                <div className="flex items-center gap-3">
                  <FileText className="w-4 h-4 text-blue-400" />
                  <span>Resume Analysis</span>
                </div>
                <span className="text-[10px] text-emerald-400 font-bold">88%</span>
              </button>

              {/* Aptitude Practice */}
              <button
                onClick={() => handleNav('dashboard')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-all duration-150"
              >
                <div className="flex items-center gap-3">
                  <BrainCircuit className="w-4 h-4 text-emerald-400" />
                  <span>Aptitude Practice</span>
                </div>
                <span className="text-[10px] text-emerald-400 font-bold">86%</span>
              </button>

              {/* Mock Interview */}
              <button
                onClick={() => handleNav('dashboard')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-all duration-150"
              >
                <div className="flex items-center gap-3">
                  <Mic className="w-4 h-4 text-purple-400" />
                  <span>Mock Interview</span>
                </div>
                <span className="text-[10px] text-purple-400 font-bold">AI Active</span>
              </button>

              {/* Career Roadmap */}
              <button
                onClick={() => handleNav('setup')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-all duration-150"
              >
                <div className="flex items-center gap-3">
                  <Briefcase className="w-4 h-4 text-amber-400" />
                  <span>Target Role & JD</span>
                </div>
              </button>

              {/* Settings */}
              <button
                onClick={() => handleNav('setup')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-all duration-150"
              >
                <div className="flex items-center gap-3">
                  <Settings className="w-4 h-4 text-slate-500" />
                  <span>Settings</span>
                </div>
              </button>
            </nav>
          </div>

          {/* Bottom Card: Pro Plan Upgrade (Matching Reference Bottom Card) */}
          <div className="p-4 m-3 rounded-2xl bg-gradient-to-b from-[#131b2e] to-[#0f1524] border border-indigo-500/20 relative overflow-hidden shadow-xl">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-1.5 bg-indigo-500/20 text-indigo-300 rounded-lg border border-indigo-500/30">
                <Zap className="w-4 h-4 text-cyan-400" />
              </div>
              <span className="text-xs font-bold text-white tracking-wide">Placement Pro</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed mb-3">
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

          {/* TOP NAVBAR (Matching Reference: Search, AI Assistant, Notification, Avatar) */}
          <header className="h-16 px-4 sm:px-8 border-b border-slate-800/80 bg-[#0d111d]/90 backdrop-blur sticky top-0 z-30 flex items-center justify-between gap-4">
            
            {/* Mobile Hamburger & Search Bar */}
            <div className="flex items-center gap-3 flex-1 max-w-lg">
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Reference Search Input with ⌘ K Shortcut */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search anything..."
                  className="w-full bg-[#111625] border border-slate-800/90 rounded-xl pl-9 pr-14 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-500 border border-slate-700/80 bg-slate-800/60 px-1.5 py-0.5 rounded pointer-events-none">
                  ⌘ K
                </span>
              </div>
            </div>

            {/* Right Actions: AI Assistant, Notification, Theme, User Avatar */}
            <div className="flex items-center gap-2.5 sm:gap-3.5">
              
              {/* AI Assistant Pill Button (Matching Reference) */}
              <button
                onClick={() => setAiAssistantOpen(!aiAssistantOpen)}
                className="px-3 py-1.5 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shadow-sm"
              >
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden sm:inline">AI Assistant</span>
              </button>

              {/* Notification Bell */}
              <button
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800/40 hover:bg-slate-800 border border-slate-800 transition relative"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                <span className="w-2 h-2 rounded-full bg-cyan-400 absolute top-1.5 right-1.5 shadow-sm shadow-cyan-400"></span>
              </button>

              {/* Theme Toggle (Visual Accent) */}
              <button
                className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800/40 hover:bg-slate-800 border border-slate-800 transition hidden sm:flex"
                title="Theme: Dark Cyber (Active)"
              >
                <Sun className="w-4 h-4" />
              </button>

              {/* Candidate Avatar Pill (Matching Reference) */}
              <button
                onClick={() => handleNav('setup')}
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-xl bg-slate-800/40 hover:bg-slate-800 border border-slate-800 transition"
              >
                <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white font-bold text-xs shadow">
                  {candidateName ? candidateName.charAt(0) : 'U'}
                </div>
                <span className="text-xs font-semibold text-slate-200 hidden md:inline truncate max-w-[90px]">
                  {candidateName.split(' ')[0]}
                </span>
              </button>

            </div>
          </header>

          {/* AI Assistant Flyout Modal / Drawer */}
          {aiAssistantOpen && (
            <div className="mx-4 mt-4 p-4 rounded-2xl bg-[#111625] border border-cyan-500/40 shadow-2xl text-xs space-y-2 relative">
              <div className="flex justify-between items-center text-cyan-400 font-bold">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Prep-Pilot AI Assistant Online
                </span>
                <button onClick={() => setAiAssistantOpen(false)} className="text-slate-400 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-slate-300">
                &ldquo;Hello {candidateName}! Your profile is aligned with Software Engineer roles. I recommend running the Resume Analysis to verify your system design keywords against the latest Job Description.&rdquo;
              </p>
              <div className="pt-2 flex gap-2">
                <button
                  onClick={() => {
                    setAiAssistantOpen(false);
                    handleNav('dashboard');
                  }}
                  className="px-3 py-1 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold"
                >
                  Go to Modules
                </button>
                <button
                  onClick={() => {
                    setAiAssistantOpen(false);
                    handleNav('setup');
                  }}
                  className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs"
                >
                  Edit Profile & JD
                </button>
              </div>
            </div>
          )}

          {/* Notifications Dropdown Modal */}
          {notificationsOpen && (
            <div className="mx-4 mt-4 p-4 rounded-2xl bg-[#111625] border border-slate-800 shadow-2xl text-xs space-y-3 relative">
              <div className="flex justify-between items-center text-slate-200 font-bold border-b border-slate-800 pb-2">
                <span className="flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-cyan-400" /> Recent Placement Alerts
                </span>
                <button onClick={() => setNotificationsOpen(false)} className="text-slate-400 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2 text-slate-300">
                <div className="p-2 bg-[#0a0d14] rounded-lg flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-white">Resume ATS Scanned</div>
                    <div className="text-[11px] text-slate-400">Achieved 88% alignment against target JD.</div>
                  </div>
                </div>
                <div className="p-2 bg-[#0a0d14] rounded-lg flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-white">AI Suggestion Ready</div>
                    <div className="text-[11px] text-slate-400">Verbal reasoning practice recommended before interview.</div>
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
            ) : (
              <UnifiedDashboard
                sessionId={1}
                onResetProfile={() => setView('setup')}
              />
            )}
          </main>

          {/* Modern Footer */}
          <footer className="border-t border-slate-800/80 py-5 px-6 text-center text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
            <div>
              Prep-Pilot Placement Preparation Platform • Member 2 Frontend Edition
            </div>
            <div className="flex items-center gap-4 text-slate-400">
              <button onClick={() => handleNav('dashboard')} className="hover:text-cyan-400 transition">
                Dashboard
              </button>
              <span>•</span>
              <button onClick={() => handleNav('setup')} className="hover:text-cyan-400 transition">
                Profile Setup
              </button>
              <span>•</span>
              <span className="text-emerald-400 flex items-center gap-1 font-mono text-[11px]">
                <ShieldCheck className="w-3.5 h-3.5" /> Systems Operational
              </span>
            </div>
          </footer>

        </div>

      </div>

    </div>
  );
}

