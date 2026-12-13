import React from 'react';
import { CheckCircle2, FileText, LayoutDashboard, RotateCcw } from 'lucide-react';
import { formatClock } from './useCountdown';

const SCORE_AREAS = ['Communication', 'Technical knowledge', 'Confidence'];
const cardClass =
  'rounded-3xl border border-violet-100 bg-white p-6 sm:p-8 shadow-xl shadow-violet-500/10 dark:border-slate-800 dark:bg-slate-900';

export default function CompletionSummary({ result, durationSeconds, total, attempted, submitted, timedOut, practice, onViewReport, onRetake, onDashboard }) {
  const score = typeof result?.overall_score === 'number' ? result.overall_score.toFixed(1) : null;
  const stats = [
    ['Interview duration', formatClock(durationSeconds)],
    ['Questions attempted', `${attempted} of ${total}`],
    ['Answers submitted', String(submitted)],
    ['Status', timedOut ? 'Time expired' : attempted < total ? 'Ended early' : 'Completed']
  ];

  return (
    <div className="mx-auto w-[94%] max-w-4xl py-8 space-y-6">
      <div className={`${cardClass} text-center`}>
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight">Interview complete</h1>
        {result?.message && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{result.message}</p>}
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-violet-50 p-4 dark:bg-slate-800/70">
              <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
              <dd className="mt-1 text-lg font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className={cardClass}>
        <h2 className="text-lg font-bold">Scores</h2>
        {!practice && (
          <p className="mt-2 text-sm">
            Report score: <strong>{score ? `${score} / 10` : 'Not available'}</strong>
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              Produced by the current report generator. Treat it as provisional, not as a verified AI assessment.
            </span>
          </p>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {SCORE_AREAS.map((area) => (
            <div key={area} className="rounded-2xl border border-dashed border-violet-300 p-4 dark:border-slate-700">
              <p className="text-sm font-semibold">{area}</p>
              <p className="mt-2 text-2xl font-extrabold text-slate-400">—</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Placeholder: not evaluated yet</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        {!practice && onViewReport && (
          <button type="button" onClick={onViewReport} className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-violet-500/25 transition hover:brightness-110">
            <FileText className="h-4 w-4" /> View Full Report
          </button>
        )}
        <button type="button" onClick={onRetake} className={!practice && onViewReport ? 'flex items-center gap-2 rounded-xl border border-violet-200 bg-white px-6 py-3 text-sm font-bold text-violet-700 transition hover:bg-violet-50 dark:border-slate-700 dark:bg-slate-900 dark:text-violet-300' : 'flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-violet-500/25 transition hover:brightness-110'}>
          <RotateCcw className="h-4 w-4" /> Retake Interview
        </button>
        <button type="button" onClick={onDashboard} className="flex items-center gap-2 rounded-xl border border-violet-200 bg-white px-6 py-3 text-sm font-bold text-violet-700 transition hover:bg-violet-50 dark:border-slate-700 dark:bg-slate-900 dark:text-violet-300">
          <LayoutDashboard className="h-4 w-4" /> Return to Dashboard
        </button>
      </div>
    </div>
  );
}
