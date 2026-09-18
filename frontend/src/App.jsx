import React, { useState, useEffect } from 'react';
import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';
import ProfileSetup from './components/profile/ProfileSetup';
import UnifiedDashboard from './components/dashboard/UnifiedDashboard';
import ResumeStudioPage from './components/resume/ResumeStudioPage';

export default function App() {
  const [view, setView] = useState('dashboard'); // 'dashboard' | 'setup' | 'resume' | 'aptitude' | 'interview'
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleNavigate = (targetView) => {
    setView(targetView);
  };

  // When targeting a specific module on dashboard, scroll to it smoothly if rendered
  useEffect(() => {
    if (view === 'aptitude' || view === 'interview') {
      const elementId = `${view}-module`;
      const el = document.getElementById(elementId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [view]);

  return (
    <div className="min-h-screen bg-theme-root text-theme-primary flex flex-col lg:flex-row antialiased selection:bg-indigo-500/20 selection:text-indigo-400">
      {/* Career-Focused Sidebar */}
      <Sidebar
        currentView={view}
        onNavigate={handleNavigate}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main App Layout Container */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Top Header */}
        <Header
          currentView={view}
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        />

        {/* Dynamic Content Area */}
        <main className="flex-1 p-4 sm:p-6 lg:px-9 lg:py-6 overflow-x-hidden">
          {view === 'setup' ? (
            <ProfileSetup onProfileComplete={() => setView('dashboard')} />
          ) : view === 'resume' ? (
            <ResumeStudioPage
              sessionId={1}
              onGoToSetup={() => setView('setup')}
              onNavigate={handleNavigate}
            />
          ) : (
            <UnifiedDashboard
              sessionId={1}
              onResetProfile={() => setView('setup')}
              focusModule={view}
            />
          )}
        </main>

        {/* Restrained Footer */}
        <footer className="px-6 sm:px-9 py-3.5 border-t border-theme-subtle text-center text-xs text-theme-muted bg-theme-surface/40">
          Prep-Pilot Placement Preparation Platform — Modular v1.0
        </footer>
      </div>
    </div>
  );
}
