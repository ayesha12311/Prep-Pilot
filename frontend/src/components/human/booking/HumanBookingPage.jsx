import React from 'react';
import { useAuth } from '../../../context/AuthContext';

export default function HumanBookingPage() {
  const { sessionId } = useAuth();

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111625]">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          Book a Human Interview
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Placeholder page (Module 4 — Person 3). Slot browsing, booking, and cancellation will be implemented on{' '}
          <code>feature/m4-booking</code>.
        </p>
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          Active session: {sessionId ?? 'Not loaded'}
        </p>
      </div>
    </div>
  );
}
