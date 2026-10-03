import React from 'react';
import { Menu, Sun, Moon, ChevronRight, ChevronDown, Search, Bell } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

const VIEW_TITLES = {
  dashboard: { title: 'Placement Readiness', section: 'Dashboard' },
  setup: { title: 'Profile & JD Setup', section: 'Candidate Profile' },
  resume: { title: 'Resume Analysis', section: 'ATS Analysis' },
  aptitude: { title: 'Aptitude Assessment', section: 'Module Report' },
  interview: { title: 'AI Interview', section: 'Module Report' },
};

export default function Header({ currentView, onToggleSidebar }) {
  const { toggleTheme, isDark } = useTheme();
  const current = VIEW_TITLES[currentView] || VIEW_TITLES.dashboard;
  const isResumeView = currentView === 'resume';

  return (
    <header className="h-[72px] bg-theme-surface border-b border-theme-subtle sticky top-0 z-30 px-6 sm:px-8 flex items-center justify-between gap-4">
      {/* Left side: Mobile menu toggle + (Search Bar on Resume Analysis OR Breadcrumbs on other pages) */}
      <div className="flex items-center space-x-3 flex-1 min-w-0">
        <button
          onClick={onToggleSidebar}
          className="lg:hidden p-2 rounded-lg text-theme-secondary hover:text-theme-primary hover:bg-theme-inner transition flex-shrink-0"
          aria-label="Open sidebar menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {isResumeView ? (
          /* Resume Analysis Top Search Bar */
          <div className="relative w-full max-w-sm sm:max-w-md">
            <Search className="w-4 h-4 text-theme-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search anything..."
              className="w-full bg-theme-inner border border-theme-subtle rounded-xl pl-9 pr-14 py-2 text-xs text-theme-primary placeholder:text-theme-muted focus:outline-none focus:border-[#2F6FE0] transition shadow-2xs"
            />
            <span className="hidden sm:inline-block absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-medium bg-theme-surface border border-theme-subtle text-theme-muted px-1.5 py-0.5 rounded shadow-2xs select-none">
              Ctrl K
            </span>
          </div>
        ) : (
          /* Breadcrumb Hierarchy for other modules */
          <div className="flex items-center space-x-2 text-xs sm:text-sm">
            <span className="text-theme-muted font-medium">Prep-Pilot</span>
            <ChevronRight className="w-3.5 h-3.5 text-theme-muted" />
            <span className="text-theme-secondary font-medium hidden sm:inline">
              {current.section}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-theme-muted hidden sm:inline" />
            <h1 className="text-theme-primary font-semibold truncate">
              {current.title}
            </h1>
          </div>
        )}
      </div>

      {/* Right side: Actions */}
      <div className="flex items-center space-x-2 sm:space-x-3 flex-shrink-0">
        {isResumeView && (
          <button
            className="p-2.5 rounded-xl bg-theme-inner border border-theme-subtle text-theme-secondary hover:text-theme-primary transition relative cursor-pointer"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-rose-500" />
          </button>
        )}

        {/* Global Theme Toggle */}
        <button
          onClick={toggleTheme}
          className="p-2.5 rounded-xl bg-theme-inner border border-theme-subtle text-theme-secondary hover:text-theme-primary hover:border-[#2F6FE0]/30 transition-colors flex items-center space-x-1.5 cursor-pointer"
          title={`Switch to ${isDark ? 'light' : 'dark'} mode`}
          aria-label="Toggle theme"
        >
          {isDark ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-[#2F6FE0]" />
          )}
          {!isResumeView && (
            <span className="text-xs font-medium text-theme-secondary hidden md:inline">
              {isDark ? 'Light' : 'Dark'}
            </span>
          )}
        </button>

        {isResumeView && (
          /* User Profile Avatar with dropdown chevron */
          <div
            className="flex items-center space-x-1.5 pl-1 cursor-pointer group select-none"
            title="User Profile & Settings"
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#7B3FF2] to-[#2F6FE0] text-white flex items-center justify-center text-xs font-bold shadow-xs">
              R
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-theme-muted group-hover:text-theme-primary transition" />
          </div>
        )}
      </div>
    </header>
  );
}

