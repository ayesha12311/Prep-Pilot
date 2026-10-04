// Develop's view names (used by handleNav / onNavigate) mapped to React Router paths.
export const VIEW_PATHS = {
  dashboard: '/dashboard',
  setup: '/setup',
  resume: '/resume',
  aptitude_bank: '/aptitude-bank',
  aptitude_quiz: '/aptitude-quiz',
};

export const pathToView = (pathname) =>
  Object.keys(VIEW_PATHS).find((view) => VIEW_PATHS[view] === pathname) || 'dashboard';

// sessionStorage keys used by OAuth login (Login.jsx writes them, OAuthCallback.jsx reads them)
export const OAUTH_RETURN_KEY = 'prep_pilot_oauth_return';
export const OAUTH_PROVIDER_KEY = 'prep_pilot_oauth_provider';
