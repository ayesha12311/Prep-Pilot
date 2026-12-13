import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, PlayCircle } from 'lucide-react';
import { readHistory } from '../interview/workspace/history';
import { formatClock } from '../interview/workspace/useCountdown';

export default function InterviewOverview({ sessionId }) {
  const navigate = useNavigate();
  const [history] = useState(() => readHistory(sessionId));
  const scored = history.filter((item) => typeof item.score === 'number');
  const stats = [
    ['Interviews finished', history.length],
    ['Practice time', formatClock(history.reduce((sum, item) => sum + (item.durationSeconds || 0), 0))],
    ['Average report score', scored.length ? `${(scored.reduce((s, i) => s + i.score, 0) / scored.length).toFixed(1)} / 10` : '—']
  ];

  return (
    <section aria-label="Interview practice" className="rounded-2xl border border-violet-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111625]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Mic className="h-5 w-5 text-violet-500" /> Mock interviews
        </h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate('/interview/practice')} className="rounded-xl border border-violet-200 px-4 py-2 text-xs font-bold text-violet-700 transition hover:bg-violet-50 dark:border-slate-700 dark:text-violet-300 dark:hover:bg-slate-800">
            Practise with sample questions
          </button>
          <button type="button" onClick={() => navigate('/interview')} className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-violet-500/25 transition hover:brightness-110">
            <PlayCircle className="h-4 w-4" /> Start New Interview
          </button>
        </div>
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-violet-50 p-3 dark:bg-slate-800/60">
            <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
            <dd className="text-xl font-extrabold">{value}</dd>
          </div>
        ))}
      </dl>

      <h3 className="mt-4 text-sm font-bold">Previous interviews</h3>
      <p className="text-xs text-slate-500 dark:text-slate-400">Saved in this browser only.</p>
      {history.length === 0 ? (
        <p className="mt-2 rounded-xl border border-dashed border-violet-200 p-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No finished interviews yet.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-violet-100 dark:divide-slate-800">
          {history.slice(0, 5).map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>{new Date(item.finishedAt).toLocaleString()}</span>
              <span className="text-slate-500 dark:text-slate-400">
                {item.practice ? 'Sample practice' : 'AI interview'} · {formatClock(item.durationSeconds)} · {item.attempted}/{item.total} questions
                {typeof item.score === 'number' ? ` · ${item.score.toFixed(1)}/10` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
