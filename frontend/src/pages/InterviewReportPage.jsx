import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { 
  ArrowLeft, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  Sparkles, 
  Mic, 
  Video, 
  MessageSquare, 
  RefreshCw, 
  ChevronDown, 
  ChevronUp 
} from 'lucide-react';

export default function InterviewReportPage({ sessionId, onBack }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedQuestions, setExpandedQuestions] = useState({});

  const fetchReport = async () => {
    if (!sessionId) {
      setError('No session ID provided.');
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError('');
      const data = await api.getInterviewReport(sessionId);
      setReport(data);
    } catch (err) {
      setError(err.message || 'Unable to retrieve interview report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [sessionId]);

  const toggleQuestion = (index) => {
    setExpandedQuestions(prev => ({
      ...prev,
      [index]: !prev[index]
    }));
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="inline-block animate-spin text-purple-400">
          <RefreshCw className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-200">Retrieving Interview Report...</h2>
        <p className="text-sm text-slate-400">Fetching evaluation metrics for Session #{sessionId}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 space-y-6">
        <div className="bg-red-950/40 border border-red-800 rounded-2xl p-6 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-red-400 mx-auto" />
          <h2 className="text-xl font-bold text-red-200">Unable to Load Report</h2>
          <p className="text-sm text-red-300">{error}</p>
          <div className="flex justify-center gap-4 pt-2">
            <button
              onClick={fetchReport}
              className="px-4 py-2 bg-red-800/60 hover:bg-red-700 text-white rounded-lg text-sm font-semibold transition flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" /> Retry
            </button>
            {onBack && (
              <button
                onClick={onBack}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm font-semibold transition"
              >
                Back to Dashboard
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Pending State (when background evaluations are running)
  if (!report || report.status === 'pending' || report.status === 'in_progress' || report.overall_score === null) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 space-y-6 text-center">
        <div className="bg-slate-800 border border-purple-500/30 rounded-2xl p-8 space-y-6 shadow-xl">
          <div className="w-14 h-14 bg-purple-900/40 border border-purple-500/40 rounded-full flex items-center justify-center mx-auto text-purple-400 animate-pulse">
            <Clock className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-white">Evaluation in Progress</h2>
            <p className="text-slate-400 text-sm mt-2 max-w-md mx-auto">
              The AI evaluators are synthesizing turn transcripts, speech pacing, and content reasoning. Your report will be ready shortly.
            </p>
          </div>
          <div className="flex justify-center gap-4 pt-4">
            <button
              onClick={fetchReport}
              className="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-semibold transition flex items-center gap-2 shadow-md"
            >
              <RefreshCw className="w-4 h-4" /> Refresh Status
            </button>
            {onBack && (
              <button
                onClick={onBack}
                className="px-5 py-2.5 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-sm font-semibold transition"
              >
                Back to Dashboard
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const {
    overall_score,
    strengths = [],
    weaknesses = [],
    advice,
    speech_score,
    visual_score,
    per_question = [],
    mode = 'ai',
    completed_at
  } = report;

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      {/* Top Navigation */}
      {onBack && (
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Candidate Dashboard
        </button>
      )}

      {/* Hero Banner: Overall Score & Mode */}
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 md:p-8 shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 bg-purple-500/20 text-purple-300 border border-purple-500/30 rounded-full text-xs font-semibold uppercase tracking-wider">
              {mode.toUpperCase()} Interview Report
            </span>
            <span className="text-xs text-slate-400">
              Session #{sessionId}
            </span>
          </div>
          <h1 className="text-3xl font-extrabold text-white">Performance Synthesis</h1>
          <p className="text-slate-400 text-sm max-w-xl">
            Multi-dimensional evaluation synthesizing technical depth, structured STAR communication, and objective audio delivery measurements.
          </p>
        </div>

        {/* Overall Score Badge */}
        <div className="bg-slate-900/90 border border-purple-500/40 rounded-2xl p-6 text-center min-w-[200px] shadow-inner">
          <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Overall Score</div>
          <div className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-cyan-400 mt-1">
            {overall_score !== null && overall_score !== undefined ? `${overall_score.toFixed(1)}/10` : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">Normalized composite score</div>
        </div>
      </div>

      {/* Multi-Dimensional Evaluator Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Speech Evaluator Card (Hidden if null) */}
        {speech_score !== null && speech_score !== undefined && (
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 shadow-lg space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-indigo-400 font-bold">
                <Mic className="w-5 h-5" />
                <h3>Speech & Delivery</h3>
              </div>
              <span className="text-sm font-extrabold text-indigo-300 bg-indigo-950/60 border border-indigo-800 px-2.5 py-0.5 rounded-lg">
                {speech_score.toFixed(1)}/10
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Descriptive acoustic measurements of speaking pace, articulation flow, and filler cadence.
            </p>
          </div>
        )}

        {/* Visual Evaluator Card (Behavioral measurements only; hidden if null) */}
        {visual_score !== null && visual_score !== undefined && (
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 shadow-lg space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-cyan-400 font-bold">
                <Video className="w-5 h-5" />
                <h3>Visual Presence</h3>
              </div>
              <span className="text-sm font-extrabold text-cyan-300 bg-cyan-950/60 border border-cyan-800 px-2.5 py-0.5 rounded-lg">
                {visual_score.toFixed(1)}/10
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Behavioral measurements (eye-contact stability and posture consistency) extracted client-side with candidate consent.
            </p>
          </div>
        )}
      </div>

      {/* Strengths & Weaknesses Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Strengths */}
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 shadow-lg space-y-4">
          <div className="flex items-center gap-2 text-emerald-400 font-bold">
            <CheckCircle2 className="w-5 h-5" />
            <h3 className="text-lg">Key Strengths</h3>
          </div>
          <ul className="space-y-2.5 text-sm text-slate-300">
            {strengths.length > 0 ? (
              strengths.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 bg-slate-900/60 p-3 rounded-lg border border-slate-800">
                  <span className="text-emerald-400 font-bold">•</span>
                  <span>{item}</span>
                </li>
              ))
            ) : (
              <li className="text-slate-500 italic">No specific strengths documented.</li>
            )}
          </ul>
        </div>

        {/* Weaknesses / Areas for Improvement */}
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 shadow-lg space-y-4">
          <div className="flex items-center gap-2 text-amber-400 font-bold">
            <AlertTriangle className="w-5 h-5" />
            <h3 className="text-lg">Areas to Improve</h3>
          </div>
          <ul className="space-y-2.5 text-sm text-slate-300">
            {weaknesses.length > 0 ? (
              weaknesses.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 bg-slate-900/60 p-3 rounded-lg border border-slate-800">
                  <span className="text-amber-400 font-bold">•</span>
                  <span>{item}</span>
                </li>
              ))
            ) : (
              <li className="text-slate-500 italic">No specific improvement areas flagged.</li>
            )}
          </ul>
        </div>
      </div>

      {/* Actionable Advice Banner */}
      {advice && (
        <div className="bg-gradient-to-r from-purple-950/60 to-indigo-950/60 border border-purple-700/50 rounded-xl p-6 shadow-lg space-y-2">
          <div className="flex items-center gap-2 text-purple-300 font-bold text-sm uppercase tracking-wide">
            <Sparkles className="w-4 h-4" />
            <span>Targeted Action Plan</span>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">
            {advice}
          </p>
        </div>
      )}

      {/* Per-Question Breakdown with Follow-Ups */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 shadow-lg space-y-6">
        <div>
          <h2 className="text-xl font-bold text-white">Per-Question Breakdown</h2>
          <p className="text-slate-400 text-xs mt-1">
            Review detailed question exchanges, evaluator reasoning, and adaptive follow-up turns.
          </p>
        </div>

        {per_question.length === 0 ? (
          <div className="text-center py-8 text-slate-500 text-sm italic">
            No detailed question records available for this session.
          </div>
        ) : (
          <div className="space-y-4">
            {per_question.map((q, idx) => {
              const isExpanded = expandedQuestions[idx] ?? (idx === 0);
              const followUps = q.follow_ups || [];

              return (
                <div
                  key={idx}
                  className="bg-slate-900/80 border border-slate-700/80 rounded-xl overflow-hidden transition"
                >
                  {/* Header / Question Title */}
                  <button
                    onClick={() => toggleQuestion(idx)}
                    className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-800/50 transition gap-4"
                  >
                    <div className="flex items-start gap-3 flex-1">
                      <span className="px-2 py-0.5 bg-indigo-900/60 text-indigo-300 border border-indigo-700 text-xs font-semibold rounded mt-0.5 whitespace-nowrap">
                        Q{idx + 1}
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-slate-200">
                          {q.question_text}
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[11px] text-slate-400 capitalize">
                            Type: {q.type || 'Technical'}
                          </span>
                          {followUps.length > 0 && (
                            <span className="text-[11px] bg-purple-950 text-purple-300 border border-purple-800 px-1.5 py-0.2 rounded">
                              {followUps.length} Follow-up{followUps.length > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {q.content_score !== null && q.content_score !== undefined && (
                        <div className="text-right">
                          <div className="text-xs text-slate-400">Score</div>
                          <div className="text-sm font-bold text-purple-300">{q.content_score.toFixed(1)}/10</div>
                        </div>
                      )}
                      {isExpanded ? (
                        <ChevronUp className="w-5 h-5 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {/* Expanded Body */}
                  {isExpanded && (
                    <div className="px-5 pb-5 pt-2 border-t border-slate-800 space-y-4 text-xs">
                      {/* Main Candidate Answer */}
                      {q.answer && (
                        <div className="bg-slate-800/70 p-3 rounded-lg space-y-1">
                          <div className="text-slate-400 font-semibold uppercase text-[10px]">Candidate Transcript:</div>
                          <p className="text-slate-200 italic leading-relaxed">"{q.answer}"</p>
                        </div>
                      )}

                      {/* Evaluator Notes Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {q.content_reasoning && (
                          <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-700/50">
                            <span className="font-semibold text-purple-300">Content Reasoning: </span>
                            <span className="text-slate-300">{q.content_reasoning}</span>
                          </div>
                        )}
                        {q.comm_notes && (
                          <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-700/50">
                            <span className="font-semibold text-indigo-300">Communication Notes: </span>
                            <span className="text-slate-300">{q.comm_notes}</span>
                          </div>
                        )}
                      </div>

                      {/* Speech Metrics (when available) */}
                      {q.speech_metrics && (
                        <div className="bg-slate-800/40 p-3 rounded-lg border border-slate-700/40 flex flex-wrap gap-4 text-slate-300">
                          {q.speech_metrics.wpm !== undefined && (
                            <div>
                              <span className="text-slate-400">Pace: </span>
                              <span className="font-semibold text-slate-100">{q.speech_metrics.wpm} WPM</span>
                            </div>
                          )}
                          {q.speech_metrics.filler_count !== undefined && (
                            <div>
                              <span className="text-slate-400">Fillers: </span>
                              <span className="font-semibold text-slate-100">{q.speech_metrics.filler_count}</span>
                            </div>
                          )}
                          {q.speech_metrics.pitch_variation !== undefined && (
                            <div>
                              <span className="text-slate-400">Pitch Variation: </span>
                              <span className="font-semibold text-slate-100">{q.speech_metrics.pitch_variation} Hz</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Visual Behavioral Metrics (only when opted-in and available) */}
                      {q.visual_metrics && (
                        <div className="bg-slate-800/40 p-3 rounded-lg border border-slate-700/40 flex flex-wrap gap-4 text-slate-300">
                          {q.visual_metrics.eye_contact_pct !== undefined && (
                            <div>
                              <span className="text-slate-400">Eye Contact: </span>
                              <span className="font-semibold text-cyan-300">{q.visual_metrics.eye_contact_pct}%</span>
                            </div>
                          )}
                          {q.visual_metrics.posture_stability !== undefined && (
                            <div>
                              <span className="text-slate-400">Posture Stability: </span>
                              <span className="font-semibold text-cyan-300">{q.visual_metrics.posture_stability}%</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Follow-up Turns (Nested) */}
                      {followUps.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-slate-800/80">
                          <div className="text-[11px] font-bold text-purple-400 uppercase tracking-wider flex items-center gap-1.5">
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Adaptive Cross-Questioning Exchanges ({followUps.length})</span>
                          </div>
                          <div className="space-y-2 pl-3 border-l-2 border-purple-700/40">
                            {followUps.map((fu, fIdx) => (
                              <div key={fIdx} className="bg-slate-800/40 p-2.5 rounded border border-slate-700/30 space-y-1">
                                <div className="flex items-center justify-between text-[10px] text-purple-300 font-semibold">
                                  <span>Probe Type: {fu.probe_type || 'Clarification'}</span>
                                  {fu.content_score !== null && fu.content_score !== undefined && (
                                    <span>Score: {fu.content_score.toFixed(1)}/10</span>
                                  )}
                                </div>
                                <p className="text-slate-300 italic">"{fu.transcript}"</p>
                                {fu.content_reasoning && (
                                  <p className="text-slate-400 text-[10px]">{fu.content_reasoning}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
