import React, { useState, useEffect, useRef } from 'react';
import { api } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  BrainCircuit,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  LayoutDashboard,
  ShieldCheck,
  HelpCircle,
  Send
} from 'lucide-react';

const PRACTICE_CATEGORIES = [
  'All',
  'Quantitative',
  'Logical Reasoning',
  'Verbal Ability',
  'Programming',
  'SQL',
  'OOP',
  'DBMS',
  'Data Structures',
  'Algorithms',
  'Operating Systems',
  'Computer Networks',
  'System Design',
  'JavaScript',
  'React'
];

const DIFFICULTIES = ['All', 'Easy', 'Medium', 'Hard'];

export default function AptitudeQuiz({ sessionId, onBackToBank, onQuizCompleted }) {
  const { isDark } = useTheme();

  // Mode: 'jd_assessment' (Timed Test Engine) or 'practice' (Untimed Drill)
  const [testMode, setTestMode] = useState('jd_assessment');
  const [isConfiguring, setIsConfiguring] = useState(true);

  // Profile data for JD mode
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);

  // Configuration options
  const [questionCount, setQuestionCount] = useState(10);
  const [difficulty, setDifficulty] = useState('All');
  const [durationMinutes, setDurationMinutes] = useState(10);
  const [practiceCategory, setPracticeCategory] = useState('All');

  // Test Session State
  const [testSessionId, setTestSessionId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState({}); // { [questionIdStr]: selectedOption }
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Timer state
  const [remainingSeconds, setRemainingSeconds] = useState(600);
  const [deadlineTime, setDeadlineTime] = useState(null);
  const [timerExpired, setTimerExpired] = useState(false);

  // Results State
  const [isCompleted, setIsCompleted] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // Fetch candidate profile info on mount to show target role & JD info
  useEffect(() => {
    if (sessionId == null) return; // auth still loading
    let isMounted = true;
    setProfileLoading(true);
    api.getProfile(sessionId)
      .then(data => {
        if (isMounted && data) setProfile(data);
      })
      .catch(() => {
        // Fallback gracefully if profile endpoint fails
      })
      .finally(() => {
        if (isMounted) setProfileLoading(false);
      });
    return () => { isMounted = false; };
  }, [sessionId]);

  // Timer Countdown Effect
  useEffect(() => {
    if (isConfiguring || isCompleted || !deadlineTime) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const diff = Math.max(0, Math.floor((deadlineTime - now) / 1000));
      setRemainingSeconds(diff);

      if (diff <= 0) {
        clearInterval(interval);
        setTimerExpired(true);
        handleAutoSubmitOnTimeout();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isConfiguring, isCompleted, deadlineTime]);

  // Start Test (either JD-based or Practice)
  const handleStartTest = async (forceNew = true) => {
    try {
      setLoading(true);
      setError('');
      setTimerExpired(false);
      setCurrentIndex(0);
      setUserAnswers({});

      if (testMode === 'jd_assessment') {
        // Call Member 2 Test Engine API
        const sessionData = await api.startAptitudeTest({
          sessionId,
          numQuestions: questionCount,
          difficulty,
          durationMinutes,
          forceNew
        });

        if (!sessionData.questions || sessionData.questions.length === 0) {
          setError('No questions found in question bank matching criteria. Please ensure the database is seeded.');
          setLoading(false);
          return;
        }

        setTestSessionId(sessionData.test_session_id);
        setQuestions(sessionData.questions);
        setUserAnswers(sessionData.user_answers || {});

        // Compute local target deadline using server clock synchronization
        const serverNowMs = new Date(sessionData.server_now).getTime();
        const serverDeadlineMs = new Date(sessionData.deadline).getTime();
        const clientNowMs = Date.now();
        const clockOffset = clientNowMs - serverNowMs;
        const synchronizedDeadlineMs = serverDeadlineMs + clockOffset;

        setDeadlineTime(synchronizedDeadlineMs);
        setRemainingSeconds(sessionData.remaining_seconds);
        setIsConfiguring(false);
      } else {
        // Practice Mode: Untimed random question drill
        const data = await api.getRandomAptitudeQuestions({
          category: practiceCategory,
          difficulty: difficulty,
          limit: questionCount
        });

        if (!data || data.length === 0) {
          setError('No questions found matching criteria.');
          setLoading(false);
          return;
        }

        setTestSessionId(null);
        setQuestions(data);
        setDeadlineTime(null);
        setIsConfiguring(false);
      }
    } catch (err) {
      setError(err.message || 'Failed to start aptitude session.');
    } finally {
      setLoading(false);
    }
  };

  // Select Option
  const handleSelectOption = (qId, option) => {
    const qKey = String(qId);
    const newAnswers = {
      ...userAnswers,
      [qKey]: option
    };
    setUserAnswers(newAnswers);

    // If active test session, auto-save answer to server in background
    if (testSessionId) {
      api.saveAptitudeTestAnswer(testSessionId, qId, option).catch(() => {});
    }
  };

  // Clear Option
  const handleClearOption = (qId) => {
    const qKey = String(qId);
    const newAnswers = { ...userAnswers };
    delete newAnswers[qKey];
    setUserAnswers(newAnswers);

    if (testSessionId) {
      api.saveAptitudeTestAnswer(testSessionId, qId, null).catch(() => {});
    }
  };

  // Auto-submit on timer expiry
  const handleAutoSubmitOnTimeout = async () => {
    if (submitting || isCompleted) return;
    await submitTestFinal();
  };

  // Manual Submit Trigger
  const handleManualSubmitClick = () => {
    const unattempted = questions.length - Object.keys(userAnswers).length;
    if (unattempted > 0) {
      setShowConfirmModal(true);
    } else {
      submitTestFinal();
    }
  };

  // Final Submit
  const submitTestFinal = async () => {
    try {
      setSubmitting(true);
      setShowConfirmModal(false);

      if (testSessionId) {
        // Submit to Member 2 Server Engine
        const result = await api.submitAptitudeTest(testSessionId, userAnswers);
        setTestResult(result);
        setIsCompleted(true);
        if (onQuizCompleted) {
          onQuizCompleted(result);
        }
      } else {
        // Practice Mode Client Evaluation Fallback
        let correctCount = 0;
        const review = questions.map(q => {
          const userAns = userAnswers[String(q.id)];
          const isCorrect = q.correct_answer ? userAns === q.correct_answer : userAns !== undefined;
          if (isCorrect) correctCount++;
          return {
            id: q.id,
            question: q.question,
            options: q.options,
            user_answer: userAns,
            correct_answer: q.correct_answer || 'N/A',
            is_correct: isCorrect,
            category: q.category,
            difficulty: q.difficulty,
            explanation: q.explanation
          };
        });

        const pct = Math.round((correctCount / Math.max(1, questions.length)) * 100);
        const practiceResult = {
          total_score: pct,
          percentage: pct,
          correct_count: correctCount,
          total_questions: questions.length,
          section_scores: { technical: pct, quant: pct, logical: pct, verbal: pct },
          strengths: ['Practice Drills'],
          weaknesses: ['Continuous Practice'],
          status: 'completed',
          question_review: review
        };

        // Also post to submitAptitude for session so dashboard updates
        await api.submitAptitude(sessionId, {
          section_scores: practiceResult.section_scores,
          strengths: practiceResult.strengths,
          weaknesses: practiceResult.weaknesses
        });

        setTestResult(practiceResult);
        setIsCompleted(true);
        if (onQuizCompleted) {
          onQuizCompleted(practiceResult);
        }
      }
    } catch (err) {
      setError('Error submitting test: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Timer formatting (MM:SS)
  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Count attempted & unattempted
  const attemptedCount = Object.keys(userAnswers).length;
  const unattemptedCount = Math.max(0, questions.length - attemptedCount);

  // ---------------------------------------------------------------------------
  // 1. CONFIGURATION / START SCREEN
  // ---------------------------------------------------------------------------
  if (isConfiguring) {
    const targetRoleDisplay = profile?.target_role || 'Software Developer';
    const hasJd = Boolean(profile?.job_description && profile.job_description.trim().length > 15);

    return (
      <div className={`max-w-4xl mx-auto rounded-2xl border shadow-xs p-5 sm:p-7 space-y-5 transition-colors duration-200 ${
        isDark ? 'bg-[#111625]/90 border-slate-800/90 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}>
        {/* Header */}
        <div className="flex items-center justify-between border-b pb-5 border-slate-200 dark:border-slate-700/50">
          <div className="flex items-center space-x-3.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-cyan-500/20">
              <BrainCircuit className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold tracking-tight">Aptitude Assessment Engine</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                JD-tailored question selection & timed placement exam simulation.
              </p>
            </div>
          </div>
          {onBackToBank && (
            <button
              onClick={onBackToBank}
              className={`text-xs font-semibold underline transition ${
                isDark ? 'text-slate-500 dark:text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              ← Question Bank
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Mode Selector Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 bg-slate-100 dark:bg-[#0a0d14]/80 border border-slate-200 dark:border-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => setTestMode('jd_assessment')}
            className={`py-2.5 px-4 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 ${
              testMode === 'jd_assessment'
                ? 'bg-gradient-to-r from-[#2F6FE0] to-[#4F46E5] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>JD-Tailored Timed Exam</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/30 text-cyan-200 font-mono">Recommended</span>
          </button>

          <button
            type="button"
            onClick={() => setTestMode('practice')}
            className={`py-2.5 px-4 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 ${
              testMode === 'practice'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Custom Practice Drill</span>
          </button>
        </div>

        {/* Mode Details */}
        {testMode === 'jd_assessment' ? (
          <div className="space-y-4">
            {/* Detected JD Banner */}
            <div className={`p-4 rounded-xl border flex items-start gap-3.5 ${
              isDark ? 'bg-cyan-950/30 border-cyan-800/60 text-cyan-200' : 'bg-cyan-50 border-cyan-200 text-cyan-900'
            }`}>
              <ShieldCheck className="w-5 h-5 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <div className="font-bold flex items-center gap-2">
                  <span>Target Role: <strong className="text-slate-900 dark:text-white">{targetRoleDisplay}</strong></span>
                  {hasJd ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      ✓ JD Active
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                      Standard Placement Profile
                    </span>
                  )}
                </div>
                <p className="text-slate-500 dark:text-slate-400">
                  Questions are dynamically balanced between foundational placement aptitude (Quant, Logical, Verbal) and technical domains derived from your Job Description.
                </p>
              </div>
            </div>

            {/* Test Configuration Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Question Count</label>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className={`w-full border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-cyan-500 ${
                    isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
                  }`}
                >
                  <option value={5}>5 Questions (Quick Check)</option>
                  <option value={10}>10 Questions (Standard Exam)</option>
                  <option value={15}>15 Questions (Full Test)</option>
                  <option value={20}>20 Questions (Comprehensive)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Difficulty Level</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className={`w-full border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-cyan-500 ${
                    isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
                  }`}
                >
                  {DIFFICULTIES.map(diff => (
                    <option key={diff} value={diff}>{diff} {diff === 'All' ? '(Adaptive)' : ''}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Timer Duration</label>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className={`w-full border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-cyan-500 ${
                    isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
                  }`}
                >
                  <option value={5}>5 Minutes (Sprint)</option>
                  <option value={10}>10 Minutes (Standard)</option>
                  <option value={15}>15 Minutes (Relaxed)</option>
                  <option value={20}>20 Minutes (Extended)</option>
                </select>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Category Drill</label>
                <select
                  value={practiceCategory}
                  onChange={(e) => setPracticeCategory(e.target.value)}
                  className={`w-full border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-indigo-500 ${
                    isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
                  }`}
                >
                  {PRACTICE_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className={`w-full border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-indigo-500 ${
                    isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
                  }`}
                >
                  {DIFFICULTIES.map(diff => (
                    <option key={diff} value={diff}>{diff}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Action Controls */}
        <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 font-mono">
            <Clock className="w-3.5 h-3.5" />
            <span>Server Deadline Enforced</span>
          </div>

          <div className="flex items-center space-x-3">
            {onBackToBank && (
              <button
                type="button"
                onClick={onBackToBank}
                className={`px-4 py-2 text-xs font-semibold rounded-xl border transition ${
                  isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Cancel
              </button>
            )}

            <button
              type="button"
              onClick={() => handleStartTest(true)}
              disabled={loading}
              className="px-6 py-2.5 bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white text-xs font-bold rounded-xl transition shadow-md shadow-cyan-500/20 flex items-center space-x-2"
            >
              {loading ? (
                <span>Generating Exam...</span>
              ) : (
                <>
                  <span>🚀 Launch Assessment</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 2. QUIZ COMPLETED & RESULTS REVIEW SCREEN
  // ---------------------------------------------------------------------------
  if (isCompleted && testResult) {
    const isPassing = testResult.percentage >= 60;

    return (
      <div className={`max-w-4xl mx-auto rounded-2xl border shadow-xl p-6 sm:p-8 space-y-6 transition-colors duration-200 ${
        isDark ? 'bg-[#0d111d] border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}>
        {/* Header */}
        <div className="text-center space-y-2 border-b border-slate-200 dark:border-slate-700/60 pb-6">
          <div className="text-4xl">{isPassing ? '🎉' : '📈'}</div>
          <h2 className="text-2xl font-black tracking-tight">Assessment Completed!</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {testResult.status === 'expired'
              ? 'Exam submitted at deadline expiry. Answers evaluated up to the server deadline.'
              : 'Your performance has been evaluated by the server engine and synchronized with your candidate profile.'}
          </p>
        </div>

        {/* 4 Score Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className={`p-4 rounded-xl border ${isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase">Total Score</div>
            <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
              {testResult.correct_count} / {testResult.total_questions}
            </div>
          </div>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase">Percentage</div>
            <div className={`text-2xl font-black mt-1 ${isPassing ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
              {Math.round(testResult.percentage)}%
            </div>
          </div>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase">Correct</div>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{testResult.correct_count}</div>
          </div>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase">Incorrect / Unanswered</div>
            <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
              {testResult.total_questions - testResult.correct_count}
            </div>
          </div>
        </div>

        {/* Section Breakdown Grid */}
        <div className={`p-4 rounded-xl border space-y-3 ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
          <div className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Domain Performance Breakdown</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {Object.entries(testResult.section_scores || {}).map(([sec, scoreVal]) => (
              <div key={sec} className={`p-3 rounded-lg border ${isDark ? 'bg-slate-950/60 border-slate-800/80' : 'bg-white border-slate-200'}`}>
                <div className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">{sec}</div>
                <div className="text-base font-extrabold text-cyan-600 dark:text-cyan-400 mt-0.5">{Math.round(scoreVal)}%</div>
              </div>
            ))}
          </div>
        </div>

        {/* Dashboard Sync Confirmation */}
        <div className={`p-4 rounded-xl border flex items-center justify-between ${
          isDark ? 'bg-emerald-950/20 border-emerald-800/50 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}>
          <div className="flex items-center space-x-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div className="text-xs">
              <span className="font-bold">Unified Dashboard Synchronized</span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Your Overall Placement Readiness score has been updated automatically.</p>
            </div>
          </div>
          {onQuizCompleted && (
            <button
              onClick={() => onQuizCompleted(testResult)}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition"
            >
              View Aptitude Report
            </button>
          )}
        </div>

        {/* Question Review Section with Explanations */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Detailed Solution Review</h3>
          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {(testResult.question_review || []).map((rev, idx) => (
              <div
                key={rev.id}
                className={`p-4 rounded-xl border space-y-2 text-xs ${
                  isDark ? 'bg-slate-900/60 border-slate-800/90' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    Q{idx + 1}. {rev.question}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                      rev.is_correct
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                        : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
                    }`}
                  >
                    {rev.is_correct ? '✓ Correct' : '✗ Incorrect'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Your Answer: </span>
                    <strong className={rev.is_correct ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                      {rev.user_answer || 'Unanswered'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Correct Answer: </span>
                    <strong className="text-emerald-600 dark:text-emerald-400">{rev.correct_answer}</strong>
                  </div>
                </div>

                {rev.explanation && (
                  <div className={`p-2.5 rounded-lg text-[11px] font-mono mt-2 ${
                    isDark ? 'bg-slate-950 text-slate-300 border border-slate-800/60' : 'bg-white text-slate-700 border border-slate-200'
                  }`}>
                    💡 <strong>Explanation:</strong> {rev.explanation}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-700/50 flex justify-between">
          <button
            onClick={() => setIsConfiguring(true)}
            className={`px-4 py-2 text-xs font-semibold rounded-xl border transition ${
              isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
          >
            🔄 Retake Assessment
          </button>
          {onBackToBank && (
            <button
              onClick={onBackToBank}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition shadow"
            >
              📚 Return to Question Bank
            </button>
          )}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 3. LIVE TEST INTERFACE (Split Question + Question Palette)
  // ---------------------------------------------------------------------------
  const currentQ = questions[currentIndex];
  const currentQKey = currentQ ? String(currentQ.id) : null;
  const currentSelectedAnswer = currentQKey ? userAnswers[currentQKey] : undefined;

  // Determine timer color state
  const isTimeCritical = remainingSeconds <= 60;
  const isTimeWarning = remainingSeconds <= 180 && remainingSeconds > 60;

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-6">
      {/* Top Test Header with Clock & Progress */}
      <div className={`p-4 sm:p-5 rounded-2xl border shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors duration-200 ${
        isDark ? 'bg-[#0d111d] border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 font-bold">
              {testMode === 'jd_assessment' ? 'JD Timed Assessment' : 'Practice Drill'}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Question {currentIndex + 1} of {questions.length}
            </span>
          </div>
          <h2 className="text-base font-extrabold mt-1">
            {profile?.target_role ? `${profile.target_role} Aptitude Test` : 'Placement Aptitude Exam'}
          </h2>
        </div>

        {/* Timer & Submit Controls */}
        <div className="flex items-center gap-3">
          {deadlineTime && (
            <div className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-xs font-mono font-bold transition shadow-xs ${
              isTimeCritical
                ? 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/80 dark:text-rose-300 dark:border-rose-700 animate-pulse'
                : isTimeWarning
                ? 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700'
                : isDark
                ? 'bg-slate-900 text-cyan-300 border-slate-700'
                : 'bg-slate-100 text-indigo-700 border-slate-300'
            }`}>
              <Clock className="w-4 h-4 shrink-0" />
              <span>{formatTime(remainingSeconds)}</span>
            </div>
          )}

          <button
            onClick={handleManualSubmitClick}
            disabled={submitting}
            className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold rounded-xl transition shadow flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Submit Test</span>
          </button>
        </div>
      </div>

      {/* Main Split Grid: Left Question Card (70%) + Right Question Palette (30%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Left Column: Question Card */}
        <div className={`lg:col-span-8 rounded-2xl border shadow-lg p-6 space-y-6 transition-colors duration-200 ${
          isDark ? 'bg-[#0d111d] border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}>
          {/* Question Category & Badges */}
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700/50 pb-3">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800">
                {currentQ?.category}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">
                {currentQ?.difficulty}
              </span>
            </div>

            {currentSelectedAnswer && (
              <button
                onClick={() => handleClearOption(currentQ.id)}
                className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-rose-400 underline font-semibold transition"
              >
                Clear Answer
              </button>
            )}
          </div>

          {/* Question Text */}
          <div className={`p-4 rounded-xl border text-sm leading-relaxed font-medium ${
            isDark ? 'bg-slate-900/60 border-slate-800 text-slate-100' : 'bg-slate-50 border-slate-200 text-slate-900'
          }`}>
            {currentQ?.question}
          </div>

          {/* Options */}
          <div className="space-y-2.5">
            {(currentQ?.options || []).map((opt, oIdx) => {
              const isSelected = currentSelectedAnswer === opt;
              const optionLetter = String.fromCharCode(65 + oIdx);

              return (
                <button
                  key={oIdx}
                  type="button"
                  onClick={() => handleSelectOption(currentQ.id, opt)}
                  className={`w-full p-3.5 rounded-xl border text-left text-xs transition flex items-center space-x-3.5 ${
                    isSelected
                      ? isDark
                        ? 'bg-cyan-950/40 border-cyan-500 text-cyan-200 font-semibold shadow-sm'
                        : 'bg-cyan-50 border-cyan-600 text-cyan-900 font-semibold shadow-xs'
                      : isDark
                      ? 'bg-slate-900/70 border-slate-800 text-slate-300 hover:bg-slate-800/60'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className={`w-5 h-5 rounded-md border flex items-center justify-center font-bold text-[11px] shrink-0 ${
                    isSelected
                      ? 'bg-cyan-500 text-white border-cyan-400'
                      : isDark
                      ? 'border-slate-700 text-slate-500 dark:text-slate-400'
                      : 'border-slate-300 text-slate-500'
                  }`}>
                    {optionLetter}
                  </div>
                  <span className="flex-1 leading-normal">{opt}</span>
                </button>
              );
            })}
          </div>

          {/* Navigation Controls */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-700/50 flex items-center justify-between">
            <button
              onClick={() => setCurrentIndex(prev => Math.max(0, prev - 1))}
              disabled={currentIndex === 0}
              className={`px-4 py-2 text-xs font-semibold rounded-xl border transition flex items-center gap-1.5 ${
                currentIndex === 0
                  ? 'opacity-40 cursor-not-allowed border-transparent text-slate-600'
                  : isDark
                  ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>

            <span className="text-[11px] text-slate-500 font-mono">
              {attemptedCount} of {questions.length} Attempted
            </span>

            {currentIndex < questions.length - 1 ? (
              <button
                onClick={() => setCurrentIndex(prev => Math.min(questions.length - 1, prev + 1))}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition shadow flex items-center gap-1.5"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleManualSubmitClick}
                disabled={submitting}
                className="px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold rounded-xl transition shadow flex items-center gap-1.5"
              >
                <span>Finish & Submit</span>
                <Check className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Right Column: Question Palette */}
        <div className={`lg:col-span-4 rounded-2xl border shadow-lg p-5 space-y-5 transition-colors duration-200 ${
          isDark ? 'bg-[#0d111d] border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Question Palette</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">Click any number to jump directly to that question.</p>
          </div>

          {/* Palette Legend */}
          <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-500/20 border border-emerald-500/50"></span>
              <span className="text-slate-500 dark:text-slate-400">Attempted ({attemptedCount})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded border ${isDark ? 'bg-slate-900 border-slate-700' : 'bg-slate-100 border-slate-300'}`}></span>
              <span className="text-slate-500 dark:text-slate-400">Unattempted ({unattemptedCount})</span>
            </div>
            <div className="flex items-center gap-1.5 col-span-2">
              <span className="w-3 h-3 rounded border-2 border-cyan-400 bg-cyan-500/10"></span>
              <span className="text-slate-500 dark:text-slate-400">Active Question (#{currentIndex + 1})</span>
            </div>
          </div>

          {/* Numbered Palette Grid */}
          <div className="grid grid-cols-5 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/50">
            {questions.map((q, idx) => {
              const qKey = String(q.id);
              const isAnswered = userAnswers[qKey] !== undefined;
              const isCurrent = idx === currentIndex;

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-9 rounded-xl text-xs font-mono font-bold transition flex items-center justify-center ${
                    isCurrent
                      ? 'border-2 border-cyan-500 dark:border-cyan-400 bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 shadow-sm'
                      : isAnswered
                      ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/30'
                      : isDark
                      ? 'bg-slate-900 border border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-800'
                      : 'bg-slate-100 border border-slate-300 text-slate-600 hover:bg-slate-200'
                  }`}
                  title={`Question ${idx + 1} - ${isAnswered ? 'Answered' : 'Not Answered'}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {/* Summary Box & Submit Shortcut */}
          <div className={`p-3.5 rounded-xl border space-y-2 text-xs ${
            isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>Progress:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {Math.round((attemptedCount / Math.max(1, questions.length)) * 100)}%
              </span>
            </div>
            <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-gradient-to-r from-cyan-500 to-emerald-500 h-full transition-all duration-300"
                style={{ width: `${(attemptedCount / Math.max(1, questions.length)) * 100}%` }}
              />
            </div>
          </div>
        </div>

      </div>

      {/* Confirmation Modal if Unattempted Questions Remain */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className={`max-w-md w-full rounded-2xl border p-6 shadow-2xl space-y-4 ${
            isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
              <AlertCircle className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-bold">Unattempted Questions</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              You have <strong className="text-amber-600 dark:text-amber-400">{unattemptedCount} unattempted questions</strong> out of {questions.length}. Are you sure you want to finish and submit the test now?
            </p>
            <div className="pt-2 flex justify-end space-x-3">
              <button
                onClick={() => setShowConfirmModal(false)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                  isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Review Test
              </button>
              <button
                onClick={submitTestFinal}
                disabled={submitting}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition shadow"
              >
                {submitting ? 'Submitting...' : 'Yes, Submit Now'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
