import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, Users } from 'lucide-react';
import { useTheme } from '../../../context/ThemeContext';
import { getHumanInterviewReport } from '../../../services/human/reportApi';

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
  if (normalized === 'yes') return 'Yes';
  if (normalized === 'no') return 'No';
  if (normalized === 'maybe') return 'Maybe';
  return String(value);
}

export default function HumanInterviewCard({ sessionId }) {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const [report, setReport] = useState(null);

  useEffect(() => {
    if (sessionId === null || sessionId === undefined || sessionId === '') return undefined;
    let active = true;
    getHumanInterviewReport(sessionId)
      .then((data) => {
        if (active) setReport(data);
      })
      .catch(() => {
        // Keep the dashboard intro card clean if the human report endpoint is unreachable.
        if (active) setReport(null);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  const panel = `rounded-2xl border p-5 shadow-sm space-y-4 ${isDark
    ? 'bg-[#111625]/90 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900'}`;
  const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500';
  const secondary = 'inline-flex items-center justify-center rounded-xl border border-indigo-400/50 px-4 py-2 text-sm font-semibold hover:bg-indigo-400/10';

  const isCompleted = report?.status === 'completed';
  const isPending = report?.status === 'pending' && report?.human_interview_id != null;
  const feedbackJson = report?.human_feedback_json || {};
  const purposeLabel = formatPurpose(report?.purpose ?? feedbackJson.purpose);
  const nextRoundLabel = formatNextRound(report?.next_round ?? feedbackJson.next_round);
  const reportLink = isPending
    ? `/interview/human/report/${report.human_interview_id}`
    : '/interview/human/report';

  const handleCardClick = (event) => {
    if (event.target.closest('a, button')) return;
    navigate('/interview/human/booking');
  };

  return (
    <section
      className={`${panel} cursor-pointer transition hover:border-indigo-400/50`}
      aria-label="Live interview"
      onClick={handleCardClick}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Users className="h-5 w-5 text-indigo-500" aria-hidden="true" />
            Live Interview
          </h2>
          <p className="mt-1 text-sm opacity-75">
            Schedule a live, in-app video interview with a real interviewer for practice or actual placement evaluation. No recording is stored.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(isCompleted || isPending) && (
            <Link className={secondary} to={reportLink} state={{ from: '/dashboard' }}>
              View Human Report
            </Link>
          )}
          <Link className={primary} to="/interview/human/booking">
            <Calendar className="h-4 w-4" aria-hidden="true" />
            Book Live Interview
          </Link>
        </div>
      </div>

      {isCompleted && (
        <div className="flex flex-wrap items-center gap-4 text-sm">
          {Number.isFinite(report.overall_score) && (
            <span className="font-semibold tabular-nums">Latest score: {report.overall_score} / 10</span>
          )}
          {purposeLabel && <span className="opacity-80">Purpose: {purposeLabel}</span>}
          {nextRoundLabel && <span className="opacity-80">Next round: {nextRoundLabel}</span>}
        </div>
      )}

      {isPending && (
        <p className="text-sm font-medium text-amber-600 dark:text-amber-300">
          Feedback pending{purposeLabel ? ` • ${purposeLabel}` : ''}
        </p>
      )}
    </section>
  );
}
