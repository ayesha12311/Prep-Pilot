// Develop's view names (used by handleNav / onNavigate) mapped to React Router paths.
export const VIEW_PATHS = {
  dashboard: '/dashboard',
  setup: '/setup',
  resume: '/resume',
  interview: '/interview',
  human_interview: '/interview/human/booking',
  voice_test: '/voice-test',
  aptitude: '/aptitude',
  aptitude_bank: '/aptitude',
  aptitude_quiz: '/aptitude/quiz',
  aptitude_report: '/aptitude/report',
};

// Ignore stale room URLs stored in older report history entries.
export function reportBackPath({ state }) {
  return state?.from === VIEW_PATHS.dashboard ? VIEW_PATHS.dashboard : VIEW_PATHS.interview;
}

export const pathToView = (pathname) => {
  if (pathname === '/voice-test') return 'voice_test';
  if (pathname === '/aptitude/report') return 'aptitude_report';
  if (pathname === '/aptitude/quiz' || pathname === '/aptitude-quiz') return 'aptitude_quiz';
  if (pathname === '/aptitude' || pathname === '/aptitude-bank') return 'aptitude';
  if (pathname.startsWith('/interview/human')) return 'human_interview';
  if (pathname.startsWith('/interview')) return 'interview';
  return Object.keys(VIEW_PATHS).find((view) => VIEW_PATHS[view] === pathname) || 'dashboard';
};


// sessionStorage keys used by OAuth login (Login.jsx writes them, OAuthCallback.jsx reads them)
export const OAUTH_RETURN_KEY = 'prep_pilot_oauth_return';
export const OAUTH_PROVIDER_KEY = 'prep_pilot_oauth_provider';
