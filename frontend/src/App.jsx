import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useOutletContext, useParams, useNavigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute from './components/ProtectedRoute';
import GuestRoute from './components/GuestRoute';
import AppLayout from './components/layout/AppLayout';
import { VIEW_PATHS } from './constants/routes';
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
import InterviewReport from './components/interview/InterviewReport';
import InterviewRoom from './components/interview/InterviewRoom';
import HumanReportPage from './components/human/report/HumanReportPage';
import InterviewerSlotsPage from './components/human/slots/InterviewerSlotsPage';
import HumanBookingPage from './components/human/booking/HumanBookingPage';
import HumanInterviewRoom from './components/human/room/HumanInterviewRoom';
import InterviewerFeedbackPage from './components/human/feedback/InterviewerFeedbackPage';

function DashboardPage() {
  const { handleNav } = useOutletContext();
  const { sessionId } = useAuth();
  return (
    <UnifiedDashboard
      sessionId={sessionId}
      onResetProfile={() => handleNav('setup')}
      onOpenAptitudeBank={() => handleNav('aptitude')}
      onOpenAptitudeQuiz={() => handleNav('aptitude_quiz')}
      onOpenInterview={() => handleNav('interview')}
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

function InterviewSetupPage() {
  const { handleNav } = useOutletContext();
  const { sessionId } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
      <InterviewSetup key={sessionId}
        sessionId={sessionId}
        onStarted={(started, camera) => navigate(`/interview/room/${started.interview_id}`, {
          state: {
            camera,
            timing: started?.remaining_time_seconds != null || started?.started_at
              ? {
                  started_at: started.started_at ?? null,
                  time_budget_seconds: started.time_budget_seconds ?? null,
                  remaining_time_seconds: started.remaining_time_seconds ?? null,
                }
              : null,
          },
        })}
        onGoToSetup={() => handleNav('setup')}
        onCancel={() => handleNav('dashboard')}
      />
    </div>
  );
}

// The interview room is full screen, outside AppLayout.
function InterviewRoomPage({ practice = false }) {
  const navigate = useNavigate();
  const handleNav = (view) => navigate(VIEW_PATHS[view]);
  const { interviewId: routeId } = useParams();
  const interviewId = practice ? 'practice' : routeId;
  const { sessionId } = useAuth();
  const location = useLocation();
  const validId = practice || /^[1-9]\d*$/.test(interviewId || '');
  return (
    <div>
      {validId ? (
        <InterviewRoom
          key={location.key}
          sessionId={sessionId}
          camera={!practice && location.state?.camera === true}
          interviewId={practice ? 'practice' : Number(interviewId)}
          initialTiming={!practice ? location.state?.timing ?? null : null}
          practice={practice}
          onFinished={() => handleNav('dashboard')}
          onViewReport={!practice ? () => navigate(`/interview/report/${interviewId}`, {
            replace: true,
            state: { from: '/interview' },
          }) : undefined}
          onExit={() => handleNav('dashboard')}
          onRetake={() => (practice ? navigate('/interview/practice', { replace: true }) : handleNav('interview'))}
          onPractice={() => navigate('/interview/practice')}
        />
      ) : (
        <div className="max-w-3xl mx-auto rounded-2xl border shadow-xl p-6 sm:p-8 space-y-4 bg-white border-slate-200 text-slate-900 dark:bg-[#0d111d] dark:border-slate-800 dark:text-slate-100">
          <h2 className="text-xl font-extrabold tracking-tight">Invalid interview link</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            This interview link is not valid. Start a new interview from the setup page.
          </p>
          <button
            type="button"
            onClick={() => handleNav('interview')}
            className="px-5 py-2 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white text-xs font-bold rounded-xl transition shadow-md shadow-purple-500/20"
          >
            Go to Interview Setup
          </button>
        </div>
      )}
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


            {/* Full-screen interview workspace */}
            <Route path="/interview/room/:interviewId" element={<ProtectedRoute><InterviewRoomPage /></ProtectedRoute>} />
            <Route path="/interview/practice" element={<ProtectedRoute><InterviewRoomPage practice /></ProtectedRoute>} />
            <Route path="/interview/human/room/:humanInterviewId" element={<ProtectedRoute><HumanInterviewRoom /></ProtectedRoute>} />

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
              <Route path="/aptitude" element={<AptitudeBankPage />} />
              <Route path="/aptitude/quiz" element={<AptitudeQuizPage />} />
              <Route path="/aptitude/report" element={<AptitudeReportPage />} />
              <Route path="/voice-test" element={<VoiceTestPage />} />
              <Route path="/interview" element={<InterviewSetupPage />} />
              <Route path="/interview/report/:interviewId?" element={<InterviewReport />} />

              {/* Module 4: Human Interview (pre-registered routes) */}
              <Route path="/interview/human/slots" element={<InterviewerSlotsPage />} />
              <Route path="/interview/human/booking" element={<HumanBookingPage />} />
              <Route path="/interview/human/feedback/:humanInterviewId?" element={<InterviewerFeedbackPage />} />
              <Route path="/interview/human/report/:humanInterviewId?" element={<HumanReportPage />} />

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

