import React, { useState } from 'react';
import ProfileSetup from './components/profile/ProfileSetup';
import UnifiedDashboard from './components/dashboard/UnifiedDashboard';
import InterviewReportPage from './pages/InterviewReportPage';

export default function App() {
  const [view, setView] = useState('setup'); // 'setup' | 'dashboard' | 'interview-report'
  const [sessionId, setSessionId] = useState(1);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <span className="text-2xl">✈️</span>
            <span className="text-xl font-black bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-cyan-400">
              Prep-Pilot
            </span>
            <span className="text-xs text-slate-500 border border-slate-700 px-2 py-0.5 rounded-full font-mono">
              v1.0 Modular
            </span>
          </div>

          <nav className="flex items-center space-x-4">
            <button
              onClick={() => setView('setup')}
              className={`text-sm font-semibold px-3 py-1.5 rounded-lg transition ${
                view === 'setup' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              1. Profile & JD Setup
            </button>
            <button
              onClick={() => setView('dashboard')}
              className={`text-sm font-semibold px-3 py-1.5 rounded-lg transition ${
                view === 'dashboard' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              2. Dashboard & Reports
            </button>
            <button
              onClick={() => setView('interview-report')}
              className={`text-sm font-semibold px-3 py-1.5 rounded-lg transition ${
                view === 'interview-report' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              3. Interview Report
            </button>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {view === 'setup' && (
          <ProfileSetup 
            onProfileComplete={(sid) => {
              if (sid) setSessionId(sid);
              setView('dashboard');
            }} 
          />
        )}
        {view === 'dashboard' && (
          <UnifiedDashboard 
            sessionId={sessionId} 
            onResetProfile={() => setView('setup')}
            onOpenInterviewReport={(sid) => {
              if (sid) setSessionId(sid);
              setView('interview-report');
            }}
          />
        )}
        {view === 'interview-report' && (
          <InterviewReportPage 
            sessionId={sessionId} 
            onBack={() => setView('dashboard')} 
          />
        )}
      </main>

      <footer className="border-t border-slate-800 py-6 text-center text-xs text-slate-500">
        Prep-Pilot Placement Preparation Platform — Module 3 Foundation & Reports Verified Build
      </footer>
    </div>
  );
}
