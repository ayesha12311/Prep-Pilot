import React from 'react';
import {
  LayoutDashboard,
  UserCheck,
  FileText,
  BrainCircuit,
  Mic,
  X,
  Compass
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'setup', label: 'Profile & JD', icon: UserCheck },
  { id: 'resume', label: 'Resume Analysis', icon: FileText },
  { id: 'aptitude', label: 'Aptitude', icon: BrainCircuit },
  { id: 'interview', label: 'Interview', icon: Mic },
];

export default function Sidebar({ currentView, onNavigate, isOpen, onClose }) {
  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`
          fixed top-0 bottom-0 left-0 z-50 w-[270px] min-w-[270px] h-screen
          bg-theme-surface border-r border-theme-subtle
          flex flex-col justify-between
          transition-transform duration-200 ease-in-out
          lg:translate-x-0 lg:sticky lg:top-0 lg:z-30
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}
        `}
      >
        {/* Brand Header */}
        <div className="h-[72px] px-5 flex items-center justify-between border-b border-theme-subtle">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600/20 to-purple-600/20 border border-[#2F6FE0]/30 flex items-center justify-center text-[#2F6FE0] dark:text-[#3B82F6]">
              <Compass className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-theme-primary">
                Prep-Pilot
              </span>
              <span className="block text-[11px] font-medium text-theme-muted -mt-0.5">
                Placement Readiness
              </span>
            </div>
          </div>

          {/* Close button for mobile */}
          <button
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-theme-secondary hover:text-theme-primary hover:bg-theme-inner transition"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 py-5 px-3 space-y-1.5 overflow-y-auto">
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-theme-muted">
            Platform
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id || (item.id === 'aptitude' && Boolean(currentView?.startsWith('aptitude')));

            return (
              <button
                key={item.id}
                onClick={() => {
                  onNavigate(item.id);
                  if (onClose) onClose();
                }}
                className={`
                  w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-[13px] font-medium transition-colors text-left
                  ${
                    isActive
                      ? 'bg-theme-inner text-[#2F6FE0] dark:text-[#3B82F6] font-semibold shadow-2xs'
                      : 'text-theme-secondary hover:text-theme-primary hover:bg-theme-inner/70'
                  }
                `}
              >
                <Icon
                  className={`w-4 h-4 flex-shrink-0 ${
                    isActive ? 'text-[#2F6FE0] dark:text-[#3B82F6]' : 'text-theme-muted'
                  }`}
                />
                <span className="truncate">{item.label}</span>
                {isActive && (
                  <span className="ml-auto w-1.5 h-1.5 rounded-full bg-[#2F6FE0] dark:bg-[#3B82F6]" />
                )}
              </button>
            );
          })}
        </div>
      </aside>
    </>
  );
}

