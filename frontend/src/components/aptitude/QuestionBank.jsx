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

const ROLES = [
  'All',
  'Software Developer',
  'Frontend Developer',
  'Backend Developer',
  'Full Stack Developer',
  'Data Analyst',
  'Data Scientist',
  'QA Engineer',
  'SQL Developer',
  'Java Developer',
  'Python Developer'
];

export default function QuestionBank({ onStartQuiz, onViewReport }) {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filter state
  const [category, setCategory] = useState('All');
  const [difficulty, setDifficulty] = useState('All');
  const [role, setRole] = useState('All');

  // Answer & explanation state for cards: { [qId]: { selected: option, revealed: bool } }
  const [cardState, setCardState] = useState({});

  const fetchQuestions = async () => {
    try {
      setLoading(true);
      setError('');
      const filters = {};
      if (category !== 'All') filters.category = category;
      if (difficulty !== 'All') filters.difficulty = difficulty;
      if (role !== 'All') filters.role = role;

      const data = await api.getAptitudeQuestions(filters);
      setQuestions(data);
    } catch (err) {
      setError(err.message || 'Failed to load questions from database.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuestions();
  }, []);

  const handleApplyFilters = (e) => {
    e.preventDefault();
    fetchQuestions();
  };

  const handleResetFilters = () => {
    setCategory('All');
    setDifficulty('All');
    setRole('All');
    // Fetch with no filters
    setLoading(true);
    api.getAptitudeQuestions({})
      .then(res => setQuestions(res))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  const handleOptionSelect = (qId, option) => {
    setCardState(prev => ({
      ...prev,
      [qId]: {
        ...prev[qId],
        selected: option
      }
    }));
  };

  const toggleExplanation = (qId) => {
    setCardState(prev => ({
      ...prev,
      [qId]: {
        ...prev[qId],
        revealed: !prev[qId]?.revealed
      }
    }));
  };

  const getDifficultyBadge = (diff) => {
    switch (diff?.toLowerCase()) {
      case 'easy':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-400 dark:border-emerald-800';
      case 'medium':
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-400 dark:border-amber-800';
      case 'hard':
        return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950 dark:text-rose-400 dark:border-rose-800';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    }
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Top Action & Banner Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-[#111625]/90 border border-slate-200 dark:border-slate-800/90 p-5 sm:p-6 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-2xl">📚</span>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">Aptitude Preparation</h1>
          </div>
          <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm mt-1">
            Browse, filter, and practice curated placement questions, and view your Aptitude Report to track your performance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onViewReport && (
            <button
              onClick={onViewReport}
              className="px-5 py-2.5 bg-gradient-to-r from-[#2F6FE0] to-[#4F46E5] hover:from-[#3B7BF0] hover:to-[#6366F1] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm shadow-indigo-500/20 transition duration-200 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <span>📊 View Aptitude Report</span>
            </button>
          )}
          {onStartQuiz && (
            <button
              onClick={onStartQuiz}
              className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs sm:text-sm font-semibold rounded-xl transition shadow-sm flex items-center justify-center space-x-2 shrink-0 cursor-pointer"
            >
              <span>🚀 Start Interactive Quiz</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <form onSubmit={handleApplyFilters} className="bg-white dark:bg-[#111625]/90 border border-slate-200 dark:border-slate-800/90 p-4 sm:p-5 rounded-2xl space-y-4 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Category Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-slate-200 [color-scheme:light] dark:[color-scheme:dark] focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            >
              {CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* Difficulty Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Difficulty</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-slate-200 [color-scheme:light] dark:[color-scheme:dark] focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            >
              {DIFFICULTIES.map(diff => (
                <option key={diff} value={diff}>{diff}</option>
              ))}
            </select>
          </div>

          {/* Target Role Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Target Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-slate-200 [color-scheme:light] dark:[color-scheme:dark] focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            >
              {ROLES.map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end space-x-3 pt-1 border-t border-slate-200 dark:border-slate-700/60">
          <button
            type="button"
            onClick={handleResetFilters}
            className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 dark:text-slate-300 text-xs font-semibold rounded-lg transition"
          >
            Reset Filters
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg transition shadow-md"
          >
            Apply Filters
          </button>
        </div>
      </form>

      {/* Loading & Error States */}
      {loading && (
        <div className="p-12 text-center text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-2xl">
          <div className="animate-spin text-3xl inline-block mb-2">⚙️</div>
          <div>Loading questions matching your filters...</div>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-center text-sm">
          {error}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && questions.length === 0 && (
        <div className="p-12 text-center bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-3">
          <div className="text-4xl">🔍</div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-200">No questions found</h3>
          <p className="text-slate-600 dark:text-slate-400 text-sm max-w-md mx-auto">
            Try changing your category, difficulty or role filters to explore more questions.
          </p>
          <button
            onClick={handleResetFilters}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg transition"
          >
            Reset All Filters
          </button>
        </div>
      )}

      {/* Questions Grid */}
      {!loading && !error && questions.length > 0 && (
        <div className="space-y-4">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider flex justify-between items-center px-1">
            <span>Showing {questions.length} Question(s)</span>
            <span>Prep-Pilot Bank</span>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {questions.map((q, idx) => {
              const state = cardState[q.id] || {};
              const selectedOpt = state.selected;
              const isRevealed = state.revealed;
              const isAnswered = selectedOpt !== undefined;

              return (
                <div
                  key={q.id}
                  className="bg-white dark:bg-[#111625]/90 border border-slate-200 dark:border-slate-800/90 rounded-2xl p-5 shadow-xs space-y-4 hover:border-slate-300 dark:hover:border-slate-700 transition"
                >
                  {/* Top Metadata Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700/60 pb-3">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">#{idx + 1}</span>
                      <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800 rounded-full text-xs font-semibold">
                        {q.category}
                      </span>
                      <span className={`px-2.5 py-0.5 border rounded-full text-xs font-semibold ${getDifficultyBadge(q.difficulty)}`}>
                        {q.difficulty}
                      </span>
                    </div>

                    {/* Role Tags */}
                    {q.role_tags && q.role_tags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {q.role_tags.map((tag, tIdx) => (
                          <span key={tIdx} className="bg-slate-100 text-slate-600 border border-slate-300 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700 px-2 py-0.5 rounded text-[11px]">
                            🏷️ {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Question Text */}
                  <div className="text-slate-900 dark:text-slate-100 font-medium text-base">
                    {q.question}
                  </div>

                  {/* Options */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {(q.options || []).map((opt, oIdx) => {
                      const isSelected = selectedOpt === opt;
                      const isCorrect = q.correct_answer === opt;

                      let optStyle = 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100 dark:bg-slate-900/80 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700/60';

                      if (isAnswered || isRevealed) {
                        if (isCorrect) {
                          optStyle = 'bg-emerald-50 border-emerald-500 text-emerald-800 dark:bg-emerald-950/80 dark:border-emerald-600 dark:text-emerald-200 font-semibold';
                        } else if (isSelected && !isCorrect) {
                          optStyle = 'bg-rose-50 border-rose-500 text-rose-800 dark:bg-rose-950/80 dark:border-rose-600 dark:text-rose-200 font-semibold';
                        } else {
                          optStyle = 'bg-slate-50 border-slate-200 text-slate-500 dark:bg-slate-900/40 dark:border-slate-800 dark:text-slate-500 opacity-60';
                        }
                      } else if (isSelected) {
                        optStyle = 'bg-indigo-50 border-indigo-500 text-indigo-800 dark:bg-indigo-950 dark:border-indigo-600 dark:text-indigo-200 font-semibold';
                      }

                      return (
                        <button
                          key={oIdx}
                          onClick={() => handleOptionSelect(q.id, opt)}
                          className={`p-3 rounded-lg border text-left text-sm transition flex items-center justify-between ${optStyle}`}
                        >
                          <span>{opt}</span>
                          {(isAnswered || isRevealed) && isCorrect && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold ml-2">✓ Correct</span>
                          )}
                          {(isAnswered || isRevealed) && isSelected && !isCorrect && (
                            <span className="text-rose-600 dark:text-rose-400 font-bold ml-2">✗ Incorrect</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Answer Status Banner & Explanation Toggle */}
                  <div className="flex items-center justify-between pt-2">
                    <div>
                      {isAnswered && (
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-md ${selectedOpt === q.correct_answer
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
                          }`}>
                          {selectedOpt === q.correct_answer ? '✓ Correct Answer!' : `✗ Incorrect (Correct: ${q.correct_answer})`}
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() => toggleExplanation(q.id)}
                      className="text-xs text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300 font-semibold underline flex items-center space-x-1"
                    >
                      <span>💡 {isRevealed ? 'Hide Explanation' : 'Show Explanation'}</span>
                    </button>
                  </div>

                  {/* Explanation Box */}
                  {isRevealed && (
                    <div className="bg-indigo-50/60 dark:bg-slate-900/90 border border-indigo-200 dark:border-indigo-900/60 p-4 rounded-lg text-xs space-y-1.5 animate-fadeIn">
                      <div className="font-bold text-indigo-700 dark:text-indigo-300 flex items-center space-x-1">
                        <span>💡 Answer Explanation &amp; Solution:</span>
                      </div>
                      <div className="text-slate-700 dark:text-slate-300 leading-relaxed font-mono">
                        {q.explanation || 'No detailed explanation provided for this question.'}
                      </div>
                      {q.correct_answer && (
                        <div className="text-emerald-600 dark:text-emerald-400 font-semibold pt-1">
                          Correct Answer: <span className="underline">{q.correct_answer}</span>
                        </div>
                      )}
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
