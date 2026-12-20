import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRightCircle, Calendar, FileText, Star, Target, User, Users } from 'lucide-react';
import { getHumanInterviewReport } from '../../../services/human/reportApi';
import { Card, StatusBadge, buttonClass } from '../ui/HumanUI';
import { formatPurpose, localTime } from './reportFormat';

function formatNextRound(value) {
  if (!value) return null;
  const normalized = String(value).toLowerCase();
  if (normalized === 'yes') return 'Yes';
  if (normalized === 'no') return 'No';
  if (normalized === 'maybe') return 'Maybe';
  return String(value);
}

const chip =
  'inline-flex items-center gap-1.5 rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800/70 dark:text-slate-200';

export default function HumanInterviewCard({ sessionId }) {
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

  const isCompleted = report?.status === 'completed';
  const isPending = report?.status === 'pending' && report?.human_interview_id != null;
  const feedbackJson = report?.human_feedback_json || {};
  const purposeLabel = formatPurpose(report?.purpose ?? feedbackJson.purpose);
  const nextRoundLabel = formatNextRound(report?.next_round ?? feedbackJson.next_round);
  const reportLink = isPending
    ? `/interview/human/report/${report.human_interview_id}`
    : '/interview/human/report';

  // Only real report data is shown: nothing is displayed for fields the API did not return.
  const candidate = report?.candidate_name || null;
  const when = localTime(report?.started_at ?? report?.scheduled_start ?? report?.completed_at);
  const hasScore = isCompleted && Number.isFinite(report.overall_score);
  const hasDetails = Boolean(candidate || when || hasScore || purposeLabel || nextRoundLabel || isPending);

  const handleCardClick = (event) => {
    if (event.target.closest('a, button')) return;
    navigate('/interview/human/booking');
  };

  return (
    <Card
      as="section"
      aria-label="Live interview"
      onClick={handleCardClick}
      className="cursor-pointer space-y-4 transition hover:border-violet-300 hover:shadow-md dark:hover:border-violet-500/40"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"
          >
            <Users className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Live Interview</h2>
              {isCompleted && <StatusBadge tone="success">Completed</StatusBadge>}
              {isPending && (
                <StatusBadge tone="warning">
                  Feedback pending{purposeLabel ? ` • ${purposeLabel}` : ''}
                </StatusBadge>
              )}
            </div>
            <p className="mt-1 max-w-xl text-sm text-slate-600 dark:text-slate-400">
              Schedule a live, in-app video interview with a real interviewer for practice or actual placement evaluation. No recording is stored.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {(isCompleted || isPending) && (
            <Link className={buttonClass('secondary')} to={reportLink} state={{ from: '/dashboard' }}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              View Human Report
            </Link>
          )}
          <Link className={buttonClass('primary')} to="/interview/human/booking">
            <Calendar className="h-4 w-4" aria-hidden="true" />
            Book Live Interview
          </Link>
        </div>
      </div>

      {hasDetails && (isCompleted || isPending) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          {candidate && (
            <span className={chip}>
              <User className="h-3.5 w-3.5 text-violet-500" aria-hidden="true" />
              {candidate}
            </span>
          )}
          {when && (
            <span className={chip}>
              <Calendar className="h-3.5 w-3.5 text-violet-500" aria-hidden="true" />
              {when}
            </span>
          )}
          {hasScore && (
            <span className={`${chip} font-semibold tabular-nums`}>
              <Star className="h-3.5 w-3.5 text-violet-500" aria-hidden="true" />
              Latest score: {report.overall_score} / 10
            </span>
          )}
          {isCompleted && purposeLabel && (
            <span className={chip}>
              <Target className="h-3.5 w-3.5 text-violet-500" aria-hidden="true" />
              Purpose: {purposeLabel}
            </span>
          )}
          {isCompleted && nextRoundLabel && (
            <span className={chip}>
              <ArrowRightCircle className="h-3.5 w-3.5 text-violet-500" aria-hidden="true" />
              Next round: {nextRoundLabel}
            </span>
          )}
        </div>
      )}
    </Card>
  );
}
