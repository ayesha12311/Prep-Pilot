import React, { useEffect, useState } from 'react';
import apiClient from '../../api/client';

function AptitudeReport({ sessionId, initialReport = null, onBackToAptitude, onBackToQuiz, onBackToDashboard }) {
  const [report, setReport] = useState(initialReport);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(!initialReport);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialReport) {
      setReport(initialReport);
      setLoading(false);
    }

    const loadReport = async () => {
      try {
        if (!initialReport) {
          setLoading(true);
        }
        setError('');

        const id = sessionId;

        if (!id) {
          // Auth still loading: wait for the real session id
          return;
        }

        let data;
        try {
          data = (await apiClient.get(`/aptitude/report/${id}`)).data;
        } catch {
          throw new Error('Unable to load aptitude report.');
        }
        setReport(data);

        try {
          const historyData = (await apiClient.get(`/aptitude/history/${id}`)).data;
          setHistory(Array.isArray(historyData) ? historyData : historyData.history || []);
        } catch {
          // History is optional; the main report can still be displayed.
        }
      } catch (err) {
        setError(err.message || 'Unable to load aptitude report.');
      } finally {
        setLoading(false);
      }
    };

    loadReport();
  }, [sessionId]);

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-500 dark:text-slate-400">
        Loading aptitude report...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="p-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600 dark:border-slate-800 dark:bg-[#0d111d] dark:text-slate-300">
          No aptitude report available.
        </div>
      </div>
    );
  }

  const total = report.total_questions ?? 0;
  const attempted = report.attempted_questions ?? 0;
  const correct = report.correct_answers ?? 0;
  const incorrect = report.incorrect_answers ?? 0;
  const unattempted = report.unattempted_questions ?? Math.max(total - attempted, 0);
  const accuracy = Number(report.accuracy ?? 0);
  const score = Number(report.total_score ?? report.score ?? 0);
  const timeTaken = Number(report.time_taken_seconds ?? 0);

  const categoryPerformance =
    report.category_performance ||
    report.section_scores ||
    {};

  const formatTime = (seconds) => {
    if (!seconds) return '0 min';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return secs ? `${mins}m ${secs}s` : `${mins}m`;
  };

  const cards = [
    ['Score', `${score.toFixed(1)}%`],
    ['Accuracy', `${accuracy.toFixed(1)}%`],
    ['Correct', correct],
    ['Incorrect', incorrect],
    ['Attempted', attempted],
    ['Unattempted', unattempted],
    ['Time Taken', formatTime(timeTaken)],
    ['Total Questions', total],
  ];

  return (
    <div className="space-y-5 pb-8">
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-slate-900 dark:text-white">
              Aptitude Report
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Your test performance and category-wise analysis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {(onBackToAptitude || onBackToQuiz) && (
              <button
                onClick={onBackToAptitude || onBackToQuiz}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f1422] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                ← Back to Aptitude
              </button>
            )}
            {onBackToDashboard && (
              <button
                onClick={onBackToDashboard}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#2F6FE0] to-[#4F46E5] text-white shadow-sm hover:opacity-95 transition cursor-pointer"
              >
                Dashboard
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {cards.map(([label, value]) => (
            <div
              key={label}
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs dark:border-slate-800/90 dark:bg-[#111625]/90"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {label}
              </p>
              <p className="mt-1.5 text-2xl font-extrabold text-slate-900 dark:text-white">
                {value}
              </p>
            </div>
          ))}
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800/90 dark:bg-[#111625]/90">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Performance Breakdown
            </h2>

            <div className="mt-6 space-y-5">
              {[
                ['Correct', correct, total],
                ['Incorrect', incorrect, total],
                ['Unattempted', unattempted, total],
              ].map(([label, value, max]) => {
                const percentage = max ? (value / max) * 100 : 0;

                return (
                  <div key={label}>
                    <div className="mb-2 flex justify-between text-sm">
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        {label}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {value}
                      </span>
                    </div>

                    <div className="h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-indigo-600"
                        style={{ width: `${Math.min(percentage, 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800/90 dark:bg-[#111625]/90">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Strengths & Weaknesses
            </h2>

            <div className="mt-5">
              <h3 className="text-sm font-bold text-emerald-600 dark:text-emerald-400">Strengths</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {(report.strengths || []).length ? (
                  report.strengths.map((item) => (
                    <span
                      key={item}
                      className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                    >
                      {item}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-slate-500 dark:text-slate-400">No strengths available.</span>
                )}
              </div>
            </div>

            <div className="mt-6">
              <h3 className="text-sm font-bold text-red-600 dark:text-red-400">Weaknesses</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {(report.weaknesses || []).length ? (
                  report.weaknesses.map((item) => (
                    <span
                      key={item}
                      className="rounded-full bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-400"
                    >
                      {item}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-slate-500 dark:text-slate-400">No weaknesses available.</span>
                )}
              </div>
            </div>
          </section>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800/90 dark:bg-[#111625]/90">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Category-wise Performance
          </h2>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="px-3 py-3 font-bold text-slate-500 dark:text-slate-400">Category</th>
                  <th className="px-3 py-3 font-bold text-slate-500 dark:text-slate-400">Score</th>
                  <th className="px-3 py-3 font-bold text-slate-500 dark:text-slate-400">Accuracy</th>
                </tr>
              </thead>

              <tbody>
                {Object.entries(categoryPerformance).map(([category, value]) => {
                  const data =
                    typeof value === 'object' && value !== null
                      ? value
                      : { score: value };

                  const categoryScore = Number(data.score ?? data.total ?? value ?? 0);
                  const categoryAccuracy = Number(
                    data.accuracy ?? categoryScore
                  );

                  return (
                    <tr
                      key={category}
                      className="border-b border-slate-200 dark:border-slate-800/60"
                    >
                      <td className="px-3 py-4 font-semibold text-slate-800 dark:text-slate-200">
                        {category}
                      </td>
                      <td className="px-3 py-4 text-slate-600 dark:text-slate-300">
                        {categoryScore.toFixed(1)}%
                      </td>
                      <td className="px-3 py-4">
                        <div className="flex items-center gap-3">
                          <div className="h-2 w-32 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-cyan-500"
                              style={{
                                width: `${Math.min(categoryAccuracy, 100)}%`,
                              }}
                            />
                          </div>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {categoryAccuracy.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {!Object.keys(categoryPerformance).length && (
                  <tr>
                    <td
                      colSpan="3"
                      className="px-3 py-8 text-center text-slate-500 dark:text-slate-400"
                    >
                      No category-wise performance available.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {report.answers_summary && report.answers_summary.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800/90 dark:bg-[#111625]/90">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Question Breakdown & Explanations
            </h2>
            <div className="mt-4 space-y-4">
              {report.answers_summary.map((q, idx) => {
                const userAns = (q.selected_option !== undefined && q.selected_option !== null)
                  ? q.selected_option
                  : ((q.user_answer !== undefined && q.user_answer !== null) ? q.user_answer : null);
                const isAttempted = userAns !== null && String(userAns).trim() !== '' && String(userAns).trim().toLowerCase() !== 'none';
                const correctAns = q.correct_option || q.correct_answer || '';
                const qText = q.question_text || q.question || '';
                const qKey = q.question_id || q.id || idx;

                return (
                  <div
                    key={qKey}
                    className={`p-4 rounded-xl border text-sm ${q.is_correct
                        ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-800/40 dark:bg-emerald-950/20'
                        : isAttempted
                          ? 'border-red-200 bg-red-50/50 dark:border-red-800/40 dark:bg-red-950/20'
                          : 'border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/40'
                      }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        <span className="font-mono text-xs opacity-60 mr-2">Q{idx + 1}.</span>
                        {qText}
                      </p>
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 ${q.is_correct
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                            : isAttempted
                              ? 'bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-300'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                      >
                        {q.is_correct ? 'Correct' : isAttempted ? 'Incorrect' : 'Skipped'}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="text-slate-600 dark:text-slate-300">
                        Your Answer: <strong className={q.is_correct ? 'text-emerald-600 dark:text-emerald-400' : isAttempted ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}>
                          {isAttempted ? userAns : 'Skipped'}
                        </strong>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        Correct Answer: <strong className="text-emerald-600 dark:text-emerald-400">{correctAns}</strong>
                      </div>
                    </div>
                    {q.explanation && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200/60 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                        <strong>Explanation:</strong> {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {history.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800/90 dark:bg-[#111625]/90">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Aptitude Test History
            </h2>

            <div className="mt-4 space-y-3">
              {history.map((item, index) => (
                <div
                  key={item.id || index}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">
                      Attempt {history.length - index}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.completed_at
                        ? new Date(item.completed_at).toLocaleString()
                        : 'Completed'}
                    </p>
                  </div>

                  <span className="font-bold text-cyan-600 dark:text-cyan-400">
                    {Number(item.total_score ?? item.score ?? 0).toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default AptitudeReport;
