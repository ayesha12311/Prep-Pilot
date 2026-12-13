import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';

const card = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0d111d] sm:p-6';
const muted = 'text-sm text-slate-600 dark:text-slate-300';
const link = 'font-semibold text-indigo-700 hover:underline dark:text-indigo-300';
const score = value => value == null ? 'Not scored' : `${value} / 10`;
const pending = report => ['pending', 'in_progress', 'processing'].includes(report?.status);

const hasAnswer = turn => Boolean((turn.answer ?? turn.transcript)?.trim());

function average(answers, field) {
  const values = answers.map(turn => turn[field])
    .filter(value => Number.isFinite(value) && value >= 0 && value <= 10);
  if (!values.length) return null;
  return Math.round(10 * values.reduce((sum, value) => sum + value, 0) / values.length) / 10;
}

function Feedback({ turn }) {
  const answer = turn.answer ?? turn.transcript;
  return (
    <div className="space-y-3">
      <p className="whitespace-pre-wrap">{answer}</p>
      <dl className="grid gap-3 sm:grid-cols-2">
        {[
          ['Content', turn.content_score, turn.content_reasoning],
          ['Communication', turn.comm_score, turn.comm_notes],
        ].map(([label, value, notes]) => (
          <div key={label} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <dt className="text-sm font-semibold">{label} · {score(value)}</dt>
            {notes && <dd className={muted}>{notes}</dd>}
          </div>
        ))}
      </dl>
      {turn.speech_metrics?.score != null && <p className={muted}>Speech · {score(turn.speech_metrics.score)}</p>}
      {turn.visual_metrics?.score != null && <p className={muted}>Visual · {score(turn.visual_metrics.score)}</p>}
    </div>
  );
}

function Results({ report }) {
  const questions = (report.per_question ?? [])
    .map(question => ({
      ...question,
      follow_ups: (question.follow_ups ?? []).filter(hasAnswer),
    }))
    .filter(question => hasAnswer(question) || question.follow_ups.length)
    .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
  const answers = questions.flatMap(question => [question, ...question.follow_ups]).filter(hasAnswer);
  if (!answers.length) {
    return (
      <section className={card}>
        <h2 className="mb-2 text-xl font-bold">Not scored</h2>
        <p className={muted}>The interview ended before any answers were recorded.</p>
      </section>
    );
  }

  return (
    <>
      <section className="rounded-2xl bg-gradient-to-br from-indigo-700 to-purple-800 p-6 text-white">
        <h2 className="font-medium">Overall score</h2>
        <p className="my-2 text-4xl font-bold tabular-nums">{score(report.overall_score)}</p>
        <dl className="mt-5 grid gap-4 border-t border-white/30 pt-4 sm:grid-cols-3">
          {[
            ['Answers', answers.length],
            ['Average content', score(average(answers, 'content_score'))],
            ['Average communication', score(average(answers, 'comm_score'))],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-indigo-100">{label}</dt>
              <dd className="text-xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {report.speech_score != null && <p className="mt-3">Speech · {score(report.speech_score)}</p>}
        {report.visual_score != null && <p className="mt-3">Visual · {score(report.visual_score)}</p>}
      </section>
      <div className="grid gap-4 sm:grid-cols-2">
        {[['Strengths', report.strengths], ['Weaknesses', report.weaknesses]].map(([title, items]) =>
          items?.length > 0 && <section key={title} className={card}>
            <h2 className="mb-2 font-bold">{title}</h2>
            <ul className={`list-disc space-y-2 pl-5 ${muted}`}>
              {items.map((item, i) => <li key={i}>{item}</li>)}
            </ul>
          </section>
        )}
      </div>
      {report.advice && <section className={card}>
        <h2 className="mb-2 font-bold">Advice</h2>
        <p className={`whitespace-pre-wrap ${muted}`}>{report.advice}</p>
      </section>}
      <h2 className="text-xl font-bold">Question review</h2>
      {questions.map((question, i) => (
        <article key={question.question_id ?? i} className={`${card} space-y-4`}>
          <h3 className="font-bold">{i + 1}. {question.question_text}</h3>
          {hasAnswer(question) && <Feedback turn={question} />}
          {question.follow_ups?.map((turn, index) => (
            <section key={turn.answer_id ?? index} className="space-y-2 border-l-2 border-indigo-400 pl-4">
              <h4 className="font-semibold">Follow-up {index + 1}{turn.probe_type && ` · ${turn.probe_type}`}</h4>
              <Feedback turn={turn} />
            </section>
          ))}
        </article>
      ))}
    </>
  );
}

export default function InterviewReport() {
  const { sessionId } = useAuth();
  const { interviewId } = useParams();
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState({});
  const key = `${sessionId}:${interviewId}:${retry}`;
  const { report, error } = state.key === key ? state : {};

  useEffect(() => {
    if (sessionId == null) return;
    let active = true;
    let timer;
    async function load() {
      try {
        const data = await api.getInterviewReport(sessionId, interviewId);
        if (!active) return;
        setState({ key, report: data });
        if (pending(data)) timer = setTimeout(load, 5000);
      } catch (err) {
        if (active) setState({ key, error: err.message || 'Report unavailable.' });
      }
    }
    load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [sessionId, interviewId, key]);

  return (
    <main className="mx-auto max-w-4xl space-y-5 break-words px-4 py-8 text-slate-900 dark:text-slate-100">
      <Link className={link} to="/dashboard">Back to dashboard</Link>
      <h1 className="text-3xl font-bold tracking-tight">Interview report</h1>
      {error ? (
        <div role="alert" className={card}>
          <p>{error}</p>
          <button className={link} onClick={() => setRetry(n => n + 1)}>Try again</button>
        </div>
      ) : !report ? <p role="status">Loading your report…</p>
        : pending(report) ? <p role="status" className={card}>Report pending. This page will refresh automatically.</p>
        : <Results report={report} />}
    </main>
  );
}
