import React from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';

export default function HumanInterviewRoom() {
  const { sessionId } = useAuth();
  const { humanInterviewId } = useParams();

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-8 dark:bg-[#0a0d14]">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-[#111625]">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          Live Human Interview Room
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Placeholder page (Module 4 — Person 4). Embedded Jitsi Meet video room and lifecycle controls will be implemented on{' '}
          <code>feature/m4-room</code>.
        </p>
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          Active session: {sessionId ?? 'Not loaded'} • Interview ID: {humanInterviewId}
        </p>
      </div>
    </div>
  );
}
