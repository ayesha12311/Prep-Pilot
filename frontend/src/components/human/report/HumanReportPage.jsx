import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { getHumanInterviewReport } from '../../../services/human/reportApi';

const DEFAULT_POLL_INTERVAL_MS = 5000;
const heading = 'mb-3 text-lg font-bold text-blue-800 dark:text-blue-300';
const rule = 'border-slate-200 dark:border-slate-700';

const validRating = (value) => Number.isFinite(value) && value >= 0 && value <= 10;
const scoreText = (value) => (validRating(value) ? `${value} / 10` : null);
const nonEmptyRows = (entries) => entries.filter(([, value]) => value != null && String(value).trim() !== '');

function formatPurpose(purpose) {
  if (!purpose) return null;
  const normalized = String(purpose).toLowerCase();
  if (normalized === 'practice') return 'Practice';
  if (normalized === 'actual') return 'Actual';
  return purpose;
}

function formatNextRound(value) {
  if (!value) return null;
  const normalized = String(value).toLowerCase();
  if (normalized === 'yes') return { label: 'Yes', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' };
  if (normalized === 'no') return { label: 'No', className: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' };
  if (normalized === 'maybe') return { label: 'Maybe', className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' };
  return { label: String(value), className: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200' };
}

function localTime(value) {
  if (!value) return null;
  const date = new Date(/(Z|[+-]\d\d:\d\d)$/i.test(value) ? value : `${value}Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

function formatDuration(seconds) {
  if (!Number.isInteger(seconds) || seconds < 0) return null;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours && `${hours} h`, minutes && `${minutes} min`, `${seconds % 60} s`].filter(Boolean).join(' ');
}

function Table({ data, label }) {
  if (!data.length) return null;
  return (
    <table aria-label={label} className={`w-full table-fixed border-y text-left text-sm ${rule}`}>
      <tbody>
        {data.map(([name, value]) => (
          <tr key={name} className={`border-b align-top ${rule}`}>
            <th scope="row" className="w-2/5 bg-slate-50 px-3 py-2 font-medium dark:bg-slate-800">
              {name}
            </th>
            <td className="whitespace-pre-wrap px-3 py-2 tabular-nums">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CompletedReport({ report }) {
  const feedbackJson = report.human_feedback_json || {};
  const purposeLabel = formatPurpose(report.purpose ?? feedbackJson.purpose);
  const contentRating = report.content_rating ?? feedbackJson.content_rating;
  const commRating = report.communication_rating ?? feedbackJson.communication_rating;
  const nextRound = formatNextRound(report.next_round ?? feedbackJson.next_round);

  const headerRows = nonEmptyRows([
    ['Candidate', report.candidate_name],
    ['Target role', report.target_role],
    ['Mode', 'Human interview'],
    ['Purpose', purposeLabel],
    [report.started_at ? 'Interview started' : 'Report completed', localTime(report.started_at ?? report.completed_at)],
    ['Duration', formatDuration(report.duration_seconds)],
    ['Report ID', report.id > 0 ? report.id : null],
  ]);

  const summaryRows = nonEmptyRows([
    ['Overall score', scoreText(report.overall_score) ?? 'Not scored'],
    ['Content rating', scoreText(contentRating)],
    ['Communication rating', scoreText(commRating)],
    [
      'Next-round recommendation',
      nextRound ? (
        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${nextRound.className}`}>
          {nextRound.label}
        </span>
      ) : null,
    ],
    ['Interview purpose', purposeLabel],
  ]);

  const strengths = (report.strengths ?? []).filter((item) => item?.trim());
  const weaknesses = (report.weaknesses ?? []).filter((item) => item?.trim());
  const advice = report.advice?.trim() || null;

  return (
    <>
      {headerRows.length > 0 && (
        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          {headerRows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {label}
              </dt>
              <dd className="mt-1 font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <section>
        <h2 className={heading}>Score summary</h2>
        <Table data={summaryRows} label="Score summary" />
      </section>

      {strengths.length > 0 && (
        <section>
          <h2 className={heading}>Strengths</h2>
          <ul className="list-disc space-y-1 pl-5 marker:text-blue-700 dark:marker:text-blue-300">
            {strengths.map((item, i) => (
              <li className="whitespace-pre-wrap" key={i}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      {weaknesses.length > 0 && (
        <section>
          <h2 className={heading}>Areas to improve</h2>
          <ul className="list-disc space-y-1 pl-5 marker:text-blue-700 dark:marker:text-blue-300">
            {weaknesses.map((item, i) => (
              <li className="whitespace-pre-wrap" key={i}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      {advice && (
        <section>
          <h2 className={heading}>Advice</h2>
          <p className="whitespace-pre-wrap">{advice}</p>
        </section>
      )}

      <footer className={`border-t pt-4 text-sm text-slate-600 dark:text-slate-400 ${rule}`}>
        Evaluated by your human interviewer on Prep-Pilot.
      </footer>
    </>
  );
}

function PendingReport({ report }) {
  const hasInterview = report.human_interview_id != null;
  const purposeLabel = formatPurpose(report.purpose);

  return (
    <div className="space-y-4">
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200"
      >
        <Clock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold">
            {hasInterview ? 'Report pending' : 'No human interview feedback yet'}
          </p>
          <p className="text-sm">
            {report.message ||
              (hasInterview
                ? 'Interviewer feedback is pending. This page refreshes automatically.'
                : 'Book a human interview session to receive structured interviewer feedback here.')}
          </p>
        </div>
      </div>

      {hasInterview && (
        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          {purposeLabel && (
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Purpose
              </dt>
              <dd className="mt-1 font-medium">{purposeLabel}</dd>
            </div>
          )}
          {report.interview_status && (
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Interview status
              </dt>
              <dd className="mt-1 font-medium capitalize">{String(report.interview_status).replace(/_/g, ' ')}</dd>
            </div>
          )}
          {report.scheduled_start && (
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Scheduled start
              </dt>
              <dd className="mt-1 font-medium">{localTime(report.scheduled_start)}</dd>
            </div>
          )}
          {report.ended_at && (
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Completed at
              </dt>
              <dd className="mt-1 font-medium">{localTime(report.ended_at)}</dd>
            </div>
          )}
        </dl>
      )}

      {!hasInterview && (
        <div>
          <Link
            to="/interview/human/booking"
            className="inline-flex items-center gap-2 rounded bg-blue-800 px-4 py-2 font-semibold text-white hover:bg-blue-900"
          >
            <Calendar size={16} aria-hidden="true" /> Book Live Interview
          </Link>
        </div>
      )}
    </div>
  );
}

export default function HumanReportPage({ pollIntervalMs = DEFAULT_POLL_INTERVAL_MS }) {
  const { sessionId } = useAuth();
  const { humanInterviewId } = useParams();
  const location = useLocation();
  const backPath = location.state?.from === '/dashboard' ? '/dashboard' : '/interview/human/booking';

  const [retry, setRetry] = useState(0);
  const [state, setState] = useState({});
  const key = `${sessionId}:${humanInterviewId ?? ''}:${retry}`;
  const { report, error } = state.key === key ? state : {};

  useEffect(() => {
    if (sessionId === null || sessionId === undefined || sessionId === '') return undefined;
    let active = true;
    let timer = null;

    async function load() {
      try {
        const data = await getHumanInterviewReport(sessionId, humanInterviewId);
        if (!active) return;
        setState({ key, report: data });
        if (data?.status === 'pending' && data?.human_interview_id != null) {
          timer = setTimeout(load, pollIntervalMs);
        }
      } catch (err) {
        if (!active) return;
        setState({ key, error: err?.message || 'Report unavailable.' });
      }
    }

    load();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [sessionId, humanInterviewId, key, pollIntervalMs]);

  return (
    <main className="mx-auto max-w-4xl break-words px-3 py-6 text-sm leading-relaxed text-slate-900 dark:text-slate-100">
      <nav className="mb-4 flex items-center justify-between gap-2" aria-label="Report actions">
        <Link
          to={backPath}
          className={`flex items-center gap-2 rounded border bg-white px-4 py-2 font-semibold dark:bg-slate-900 ${rule}`}
        >
          <ArrowLeft size={16} aria-hidden="true" /> Back
        </Link>
      </nav>

      <div className={`space-y-7 border bg-white p-5 dark:bg-slate-900 sm:p-12 ${rule}`}>
        <h1 className="border-b-2 border-blue-800 pb-4 text-2xl font-bold tracking-tight dark:border-blue-300 sm:text-3xl">
          Prep-Pilot Human Interview Report
        </h1>

        {error ? (
          <div role="alert" className="space-y-2">
            <p>{error}</p>
            <button type="button" className="font-semibold underline" onClick={() => setRetry((n) => n + 1)}>
              Try again
            </button>
          </div>
        ) : !report ? (
          <p role="status">Loading your human interview report...</p>
        ) : report.status === 'pending' ? (
          <PendingReport report={report} />
        ) : (
          <CompletedReport report={report} />
        )}
      </div>
    </main>
  );
}
