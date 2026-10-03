import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useOutletContext } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import GuestRoute from './components/GuestRoute';
import AppLayout from './components/layout/AppLayout';
import LandingPage from './pages/LandingPage';
import Login from './pages/Login';
import Signup from './pages/Signup';
import ForgotPassword from './components/auth/ForgotPassword';
import ResetPassword from './components/auth/ResetPassword';
import OAuthCallback from './pages/OAuthCallback';
import ProfileSetup from './components/profile/ProfileSetup';
import UnifiedDashboard from './components/dashboard/UnifiedDashboard';
import ResumeStudioPage from './components/resume/ResumeStudioPage';
import QuestionBank from './components/aptitude/QuestionBank';
import AptitudeQuiz from './components/aptitude/AptitudeQuiz';
import { VIEW_PATHS } from './constants/routes';

// Small wrappers so the teammates' components stay untouched.
// handleNav(viewName) comes from AppLayout and maps develop's view names to routes.
// TODO: replace sessionId={1} with the logged-in user's real session id (needs a backend change).

function DashboardPage() {
  const { handleNav } = useOutletContext();
  return (
    <UnifiedDashboard
      sessionId={1}
      onResetProfile={() => handleNav('setup')}
      onOpenAptitudeBank={() => handleNav('aptitude_bank')}
      onOpenAptitudeQuiz={() => handleNav('aptitude_quiz')}
    />
  );
}

function SetupPage() {
  const { handleNav } = useOutletContext();
  return (
    <ProfileSetup
      onProfileComplete={() => handleNav('dashboard')}
      onCancel={() => handleNav('dashboard')}
    />
  );
}

function ResumePage() {
  const { handleNav } = useOutletContext();
  return (
    <ResumeStudioPage
      sessionId={1}
      onGoToSetup={() => handleNav('setup')}
      onNavigate={handleNav}
    />
  );
}

function AptitudeBankPage() {
  const { handleNav } = useOutletContext();
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
      <QuestionBank
        onStartQuiz={() => handleNav('aptitude_quiz')}
      />
    </div>
  );
}

function AptitudeQuizPage() {
  const { handleNav } = useOutletContext();
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
      <AptitudeQuiz
        sessionId={1}
        onBackToBank={() => handleNav('aptitude_bank')}
        onQuizCompleted={() => handleNav('dashboard')}
      />
    </div>
  );
}

// ThemeProvider lives in main.jsx
export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/auth/callback" element={<OAuthCallback />} />

          {/* Logged-out only */}
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
          </Route>

          {/* Logged-in only */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path={VIEW_PATHS.dashboard} element={<DashboardPage />} />
              <Route path={VIEW_PATHS.setup} element={<SetupPage />} />
              <Route path={VIEW_PATHS.resume} element={<ResumePage />} />
              <Route path={VIEW_PATHS.aptitude_bank} element={<AptitudeBankPage />} />
              <Route path={VIEW_PATHS.aptitude_quiz} element={<AptitudeQuizPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
