import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useOutletContext } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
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
import InterviewSetup from './components/interview/InterviewSetup';
import UnifiedDashboard from './components/dashboard/UnifiedDashboard';
import ResumeStudioPage from './components/resume/ResumeStudioPage';
import QuestionBank from './components/aptitude/QuestionBank';
import AptitudeQuiz from './components/aptitude/AptitudeQuiz';
import AptitudeReport from './components/aptitude/AptitudeReport';
import VoiceTestPage from './pages/interview/VoiceTestPage';

function DashboardPage() {
  const { handleNav } = useOutletContext();
  const { sessionId } = useAuth();
  return (
    <UnifiedDashboard
      sessionId={sessionId}
      onResetProfile={() => handleNav('setup')}
      onOpenAptitudeBank={() => handleNav('aptitude')}
      onOpenAptitudeQuiz={() => handleNav('aptitude_quiz')}
      onOpenInterview={() => handleNav('voice_test')}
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
  const { sessionId } = useAuth();
  return (
    <ResumeStudioPage
      sessionId={sessionId}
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
        onViewReport={() => handleNav('aptitude_report')}
      />
    </div>
  );
}

function AptitudeQuizPage() {
  const { handleNav } = useOutletContext();
  const { sessionId } = useAuth();
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
      <AptitudeQuiz
        sessionId={sessionId}
        onBackToBank={() => handleNav('aptitude')}
        onQuizCompleted={() => handleNav('aptitude_report')}
      />
    </div>
  );
}

function AptitudeReportPage() {
  const { handleNav } = useOutletContext();
  const { sessionId } = useAuth();
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
      <AptitudeReport
        sessionId={sessionId}
        onBackToAptitude={() => handleNav('aptitude')}
        onBackToQuiz={() => handleNav('aptitude_quiz')}
        onBackToDashboard={() => handleNav('dashboard')}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public marketing landing */}
            <Route path="/" element={<LandingPage />} />

            {/* Public auth pages: redirect to /dashboard if candidate is already logged in */}
            <Route
              path="/login"
              element={
                <GuestRoute>
                  <Login />
                </GuestRoute>
              }
            />
            <Route
              path="/signup"
              element={
                <GuestRoute>
                  <Signup />
                </GuestRoute>
              }
            />
            <Route
              path="/forgot-password"
              element={
                <GuestRoute>
                  <ForgotPassword />
                </GuestRoute>
              }
            />
            <Route
              path="/reset-password"
              element={
                <GuestRoute>
                  <ResetPassword />
                </GuestRoute>
              }
            />

            {/* OAuth callback landing: exchanged one-time code for session token */}
            <Route path="/auth/callback" element={<OAuthCallback />} />
            <Route path="/oauth/callback" element={<OAuthCallback />} />


            {/* Protected application views wrapped in AppLayout */}
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/setup" element={<SetupPage />} />
              <Route path="/resume" element={<ResumePage />} />
              <Route path="/interview" element={<InterviewSetup />} />
              <Route path="/aptitude" element={<AptitudeBankPage />} />
              <Route path="/aptitude/quiz" element={<AptitudeQuizPage />} />
              <Route path="/aptitude/report" element={<AptitudeReportPage />} />
              <Route path="/voice-test" element={<VoiceTestPage />} />

              {/* Backward compatibility redirects */}
              <Route path="/aptitude-bank" element={<Navigate to="/aptitude" replace />} />
              <Route path="/aptitude-quiz" element={<Navigate to="/aptitude/quiz" replace />} />
            </Route>

            {/* Catch-all redirect to landing */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

