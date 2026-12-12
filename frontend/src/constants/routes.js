// Develop's view names (used by handleNav / onNavigate) mapped to React Router paths.
export const VIEW_PATHS = {
  dashboard: '/dashboard',
  setup: '/setup',
  resume: '/resume',
  aptitude: '/aptitude',
  aptitude_bank: '/aptitude',
  aptitude_quiz: '/aptitude/quiz',
  aptitude_report: '/aptitude/report',
  interview: '/interview',
};

export const pathToView = (pathname) => {
  if (pathname === '/aptitude/report') return 'aptitude_report';
  if (pathname === '/aptitude/quiz' || pathname === '/aptitude-quiz') return 'aptitude_quiz';
  if (pathname === '/aptitude' || pathname === '/aptitude-bank') return 'aptitude';
  if (pathname.startsWith('/interview')) return 'interview';
  return Object.keys(VIEW_PATHS).find((view) => VIEW_PATHS[view] === pathname) || 'dashboard';
};


// sessionStorage keys used by OAuth login (Login.jsx writes them, OAuthCallback.jsx reads them)
export const OAUTH_RETURN_KEY = 'prep_pilot_oauth_return';
export const OAUTH_PROVIDER_KEY = 'prep_pilot_oauth_provider';
