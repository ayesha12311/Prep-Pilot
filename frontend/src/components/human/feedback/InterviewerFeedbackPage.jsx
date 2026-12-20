import React from 'react';
import { useParams } from 'react-router-dom';

export default function InterviewerFeedbackPage() {
  const { humanInterviewId } = useParams();

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111625]">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          Interviewer Feedback
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Placeholder page (Module 4 — Person 5). Pending feedback queue, autosave draft form, and submission will be implemented on{' '}
          <code>feature/m4-feedback</code>.
        </p>
        {humanInterviewId && (
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            Interview ID: {humanInterviewId}
          </p>
        )}
      </div>
    </div>
  );
}
