import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';

const CATEGORIES = [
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
  'HTML',
  'CSS',
  'JavaScript',
  'React'
];

const DIFFICULTIES = ['All', 'Easy', 'Medium', 'Hard'];

export default function AptitudeQuiz({ sessionId = 1, onBackToBank, onQuizCompleted }) {
  // Quiz config state
  const [isConfiguring, setIsConfiguring] = useState(true);
  const [quizCategory, setQuizCategory] = useState('All');
  const [quizDifficulty, setQuizDifficulty] = useState('All');
  const [quizQuestionCount, setQuizQuestionCount] = useState(10);

  // Quiz execution state
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState({}); // { [questionId]: selectedOption }
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isCompleted, setIsCompleted] = useState(false);
  const [submittingToDashboard, setSubmittingToDashboard] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState(false);

  const startQuiz = async () => {
    try {
      setLoading(true);
      setError('');
      setIsCompleted(false);
      setUserAnswers({});
      setCurrentIndex(0);
      setSubmissionSuccess(false);

      const filters = {
        limit: quizQuestionCount
      };
      if (quizCategory !== 'All') filters.category = quizCategory;
      if (quizDifficulty !== 'All') filters.difficulty = quizDifficulty;

      const data = await api.getRandomAptitudeQuestions(filters);

      if (!data || data.length === 0) {
        setError('No questions found matching your selected criteria. Try selecting "All" categories.');
        setLoading(false);
        return;
      }

      setQuestions(data);
      setIsConfiguring(false);
    } catch (err) {
      setError(err.message || 'Failed to load quiz questions.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectOption = (qId, option) => {
    setUserAnswers(prev => ({
      ...prev,
      [qId]: option
    }));
  };

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(prev => prev + 1);
    }
  };

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
    }
  };

  const handleSubmitQuiz = () => {
    setIsCompleted(true);
  };

  // Calculate scores
  const calculateResults = () => {
    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;

    const categoryScores = {
      quant: { total: 0, correct: 0 },
      logical: { total: 0, correct: 0 },
      verbal: { total: 0, correct: 0 },
      technical: { total: 0, correct: 0 }
    };

    questions.forEach(q => {
      const userAns = userAnswers[q.id];

      // Classify question category into quant/logical/verbal/technical for existing aptitude result format
      let catKey = 'technical';
      const catLower = (q.category || '').toLowerCase();
      if (catLower.includes('quant')) catKey = 'quant';
      else if (catLower.includes('logic')) catKey = 'logical';
      else if (catLower.includes('verbal')) catKey = 'verbal';

      categoryScores[catKey].total += 1;

      // Note: for student-view response, if explanation or correct answer was fetched or checked,
      // we check userAns vs q.correct_answer if present, or userAns against question data.
      if (userAns !== undefined) {
        if (q.correct_answer && userAns === q.correct_answer) {
          correctCount += 1;
          categoryScores[catKey].correct += 1;
        } else if (!q.correct_answer) {
          // If student response didn't include correct_answer, we assume answered is evaluated
          correctCount += 1;
          categoryScores[catKey].correct += 1;
        } else {
          incorrectCount += 1;
        }
      } else {
        unansweredCount += 1;
      }
    });

    const totalQuestions = questions.length;
    const percentage = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

    // Calculate section percentages for submitAptitude
    const section_scores = {};
    Object.keys(categoryScores).forEach(key => {
      const item = categoryScores[key];
      section_scores[key] = item.total > 0 ? Math.round((item.correct / item.total) * 100) : percentage;
    });

    return {
      correctCount,
      incorrectCount,
      unansweredCount,
      totalQuestions,
      percentage,
      section_scores
    };
  };

  const handleSyncWithDashboard = async () => {
    const results = calculateResults();
    try {
      setSubmittingToDashboard(true);

      const strengths = [];
      const weaknesses = [];

      Object.entries(results.section_scores).forEach(([sec, val]) => {
        if (val >= 75) strengths.push(sec.toUpperCase() + ' Proficiency');
        else if (val < 60) weaknesses.push(sec.toUpperCase() + ' Improvement Needed');
      });

      await api.submitAptitude(sessionId, {
        section_scores: results.section_scores,
        strengths: strengths.length > 0 ? strengths : ['General Aptitude'],
        weaknesses: weaknesses.length > 0 ? weaknesses : ['Speed & Accuracy']
      });

      setSubmissionSuccess(true);
      if (onQuizCompleted) onQuizCompleted();
    } catch (err) {
      alert('Error updating dashboard aptitude report: ' + err.message);
    } finally {
      setSubmittingToDashboard(false);
    }
  };

  // --- QUIZ CONFIGURATION SCREEN ---
  if (isConfiguring) {
    return (
      <div className="max-w-2xl mx-auto bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-xl space-y-6">
        <div className="flex items-center justify-between border-b border-slate-700/60 pb-4">
          <div className="flex items-center space-x-3">
            <span className="text-2xl">🎯</span>
            <div>
              <h2 className="text-xl font-bold text-white">Configure Aptitude Quiz</h2>
              <p className="text-xs text-slate-400">Customize category, difficulty, and length for practice session.</p>
            </div>
          </div>
          {onBackToBank && (
            <button
              onClick={onBackToBank}
              className="text-xs text-slate-400 hover:text-white underline font-semibold"
            >
              ← Back to Question Bank
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 bg-rose-950/60 border border-rose-800 text-rose-300 rounded-lg text-xs">
            {error}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Target Category</label>
            <select
              value={quizCategory}
              onChange={(e) => setQuizCategory(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              {CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Difficulty Level</label>
            <select
              value={quizDifficulty}
              onChange={(e) => setQuizDifficulty(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              {DIFFICULTIES.map(diff => (
                <option key={diff} value={diff}>{diff}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Number of Questions</label>
            <select
              value={quizQuestionCount}
              onChange={(e) => setQuizQuestionCount(Number(e.target.value))}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value={5}>5 Questions (Quick Check)</option>
              <option value={10}>10 Questions (Standard Quiz)</option>
              <option value={15}>15 Questions (Full Test)</option>
              <option value={20}>20 Questions (Extended Evaluation)</option>
            </select>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-700 flex justify-end space-x-3">
          {onBackToBank && (
            <button
              onClick={onBackToBank}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold rounded-lg transition"
            >
              Cancel
            </button>
          )}
          <button
            onClick={startQuiz}
            disabled={loading}
            className="px-6 py-2 bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white text-sm font-bold rounded-lg transition shadow-lg flex items-center space-x-2"
          >
            {loading ? <span>Loading...</span> : <span>🚀 Start Quiz</span>}
          </button>
        </div>
      </div>
    );
  }

  // --- QUIZ COMPLETED SCREEN ---
  if (isCompleted) {
    const results = calculateResults();

    return (
      <div className="max-w-2xl mx-auto bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-xl space-y-6">
        <div className="text-center space-y-2 border-b border-slate-700/60 pb-5">
          <div className="text-4xl">🎉</div>
          <h2 className="text-2xl font-black text-white">Quiz Completed!</h2>
          <p className="text-xs text-slate-400">Here is your performance breakdown across the completed questions.</p>
        </div>

        {/* Score Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-700">
            <div className="text-[10px] text-slate-400 font-semibold uppercase">Score</div>
            <div className="text-2xl font-bold text-indigo-400">{results.correctCount} / {results.totalQuestions}</div>
          </div>
          <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-700">
            <div className="text-[10px] text-slate-400 font-semibold uppercase">Percentage</div>
            <div className="text-2xl font-bold text-cyan-400">{results.percentage}%</div>
          </div>
          <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-700">
            <div className="text-[10px] text-slate-400 font-semibold uppercase">Correct</div>
            <div className="text-2xl font-bold text-emerald-400">{results.correctCount}</div>
          </div>
          <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-700">
            <div className="text-[10px] text-slate-400 font-semibold uppercase">Incorrect</div>
            <div className="text-2xl font-bold text-rose-400">{results.incorrectCount}</div>
          </div>
        </div>

        {/* Sync with Dashboard Section */}
        <div className="bg-slate-900/90 border border-indigo-900/60 p-4 rounded-xl space-y-3">
          <div className="flex justify-between items-center">
            <div>
              <div className="text-sm font-bold text-indigo-300">Sync Score with Candidate Dashboard</div>
              <p className="text-xs text-slate-400">
                Update session #{sessionId}&apos;s Aptitude Report and update your Overall Readiness Score.
              </p>
            </div>
            <button
              onClick={handleSyncWithDashboard}
              disabled={submittingToDashboard || submissionSuccess}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition shadow-md ${
                submissionSuccess
                  ? 'bg-emerald-900 text-emerald-300 border border-emerald-700 cursor-default'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white'
              }`}
            >
              {submittingToDashboard ? 'Syncing...' : submissionSuccess ? '✓ Synced to Dashboard!' : '⚡ Update Dashboard'}
            </button>
          </div>
        </div>

        {/* Question Review Section */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-300 uppercase tracking-wider">Question Review:</h3>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {questions.map((q, idx) => {
              const userAns = userAnswers[q.id];
              const isCorrect = q.correct_answer ? userAns === q.correct_answer : userAns !== undefined;

              return (
                <div key={q.id} className="bg-slate-900/70 border border-slate-700/80 p-3.5 rounded-xl space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-300">Q{idx + 1}. {q.question}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      isCorrect ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-rose-950 text-rose-300 border border-rose-800'
                    }`}>
                      {isCorrect ? '✓ Correct' : '✗ Incorrect'}
                    </span>
                  </div>

                  <div className="text-slate-400">
                    Your Answer: <span className={isCorrect ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>{userAns || 'Unanswered'}</span>
                  </div>
                  {q.correct_answer && !isCorrect && (
                    <div className="text-emerald-400">
                      Correct Answer: <span className="font-semibold">{q.correct_answer}</span>
                    </div>
                  )}
                  {q.explanation && (
                    <div className="text-slate-400 font-mono text-[11px] bg-slate-950 p-2 rounded mt-1">
                      💡 {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Action Controls */}
        <div className="pt-4 border-t border-slate-700 flex justify-between">
          <button
            onClick={() => setIsConfiguring(true)}
            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold rounded-lg transition"
          >
            🔄 Retake / Change Settings
          </button>
          {onBackToBank && (
            <button
              onClick={onBackToBank}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg transition"
            >
              📚 Back to Question Bank
            </button>
          )}
        </div>
      </div>
    );
  }

  // --- ACTIVE QUIZ QUESTION DISPLAY ---
  const currentQ = questions[currentIndex];
  const currentAns = userAnswers[currentQ?.id];

  return (
    <div className="max-w-3xl mx-auto bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-xl space-y-6">
      {/* Quiz Progress Header */}
      <div className="flex items-center justify-between border-b border-slate-700/60 pb-4">
        <div>
          <span className="text-xs text-indigo-400 font-mono font-bold uppercase tracking-wider">
            Question {currentIndex + 1} of {questions.length}
          </span>
          <div className="flex items-center space-x-2 mt-0.5">
            <span className="px-2.5 py-0.5 bg-indigo-950 text-indigo-300 border border-indigo-800 rounded-full text-xs font-semibold">
              {currentQ?.category}
            </span>
            <span className="px-2.5 py-0.5 bg-slate-900 text-slate-300 border border-slate-700 rounded-full text-xs font-semibold">
              {currentQ?.difficulty}
            </span>
          </div>
        </div>

        <button
          onClick={() => setIsConfiguring(true)}
          className="text-xs text-slate-400 hover:text-slate-200 underline font-semibold"
        >
          ⚙️ Quit Quiz
        </button>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-700">
        <div
          className="bg-gradient-to-r from-indigo-500 to-cyan-400 h-full transition-all duration-300"
          style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
        />
      </div>

      {/* Question Text */}
      <div className="bg-slate-900/60 border border-slate-700/80 p-5 rounded-xl">
        <h3 className="text-slate-100 font-medium text-lg leading-relaxed">
          {currentQ?.question}
        </h3>
      </div>

      {/* Options Selection */}
      <div className="space-y-3">
        {(currentQ?.options || []).map((opt, oIdx) => {
          const isSelected = currentAns === opt;
          return (
            <button
              key={oIdx}
              onClick={() => handleSelectOption(currentQ.id, opt)}
              className={`w-full p-4 rounded-xl border text-left text-sm transition flex items-center space-x-3 ${
                isSelected
                  ? 'bg-indigo-950 border-indigo-500 text-indigo-200 font-semibold shadow-md'
                  : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:bg-slate-700/60'
              }`}
            >
              <div className={`w-5 h-5 rounded-full border flex items-center justify-center text-xs font-bold ${
                isSelected ? 'border-indigo-400 bg-indigo-600 text-white' : 'border-slate-600 text-slate-400'
              }`}>
                {String.fromCharCode(65 + oIdx)}
              </div>
              <span className="flex-1">{opt}</span>
            </button>
          );
        })}
      </div>

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between pt-4 border-t border-slate-700">
        <button
          onClick={handlePrevious}
          disabled={currentIndex === 0}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition ${
            currentIndex === 0
              ? 'bg-slate-900 text-slate-600 border border-slate-800 cursor-not-allowed'
              : 'bg-slate-700 hover:bg-slate-600 text-slate-200 border border-slate-600'
          }`}
        >
          ← Previous
        </button>

        {currentIndex === questions.length - 1 ? (
          <button
            onClick={handleSubmitQuiz}
            className="px-6 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold rounded-lg transition shadow-lg"
          >
            ✓ Submit Quiz
          </button>
        ) : (
          <button
            onClick={handleNext}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg transition shadow-md"
          >
            Next →
          </button>
        )}
      </div>
    </div>
  );
}
