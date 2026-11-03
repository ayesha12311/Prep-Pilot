import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';

export default function UnifiedDashboard({ sessionId = 1, onResetProfile, onOpenInterviewReport }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [startingInterview, setStartingInterview] = useState(false);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.getDashboard(sessionId);
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [sessionId]);

  const handleRunResumeAnalysis = async () => {
    try {
      await api.analyzeResume(sessionId);
      fetchDashboardData();
    } catch (err) {
      alert('Error running Resume Analysis: ' + err.message);
    }
  };

  const handleSimulateAptitude = async () => {
    try {
      await api.submitAptitude(sessionId, {
        section_scores: { quant: 85, logical: 90, verbal: 75, technical: 95 },
        strengths: ["Logical Reasoning", "Data Structures"],
        weaknesses: ["Verbal Ability"]
      });
      fetchDashboardData();
    } catch (err) {
      alert('Error submitting Aptitude Test: ' + err.message);
    }
  };

  const handleSimulateInterview = async () => {
    try {
      await api.submitInterview(sessionId, {
        mode: "AI",
        content_score: 88,
        communication_score: 82,
        delivery_score: 85,
        feedback: "Strong technical depth. Articulate STAR framework response clearly.",
        suggestions: ["Maintain steady voice pitch.", "Elaborate on system scale metrics."]
      });
      fetchDashboardData();
    } catch (err) {
      alert('Error submitting Interview: ' + err.message);
    }
  };

  const handleStartRealAIInterview = async () => {
    try {
      setStartingInterview(true);
      const startRes = await api.startAIInterview(sessionId, false);
      const finishRes = await api.finishAIInterview(startRes.interview_id);
      await fetchDashboardData();
      if (onOpenInterviewReport) {
        onOpenInterviewReport(sessionId);
      }
    } catch (err) {
      alert('Error starting AI Interview: ' + err.message);
    } finally {
      setStartingInterview(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-slate-400">Loading Prep-Pilot Dashboard...</div>;
  if (error) return <div className="p-8 text-center text-red-400 bg-red-950/40 rounded-xl border border-red-800 m-6">{error}</div>;

  const { resume_report, aptitude_report, interview_report, overall_readiness_score, completed_modules_count, target_role } = data;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      {/* Header & Overall Readiness Score Banner */}
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
        <div>
          <span className="px-3 py-1 bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 rounded-full text-xs font-semibold uppercase tracking-wider">
            Target Role: {target_role}
          </span>
          <h1 className="text-3xl font-extrabold text-white mt-2">Candidate Placement Readiness</h1>
          <p className="text-slate-400 text-sm mt-1">
            Anchored to shared JD input. Separate transparent reports across {completed_modules_count} completed module(s).
          </p>
        </div>

        <div className="bg-slate-900/80 border border-indigo-500/30 rounded-2xl p-6 text-center min-w-[220px]">
          <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Overall Readiness</div>
          <div className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-cyan-400 mt-1">
            {overall_readiness_score}%
          </div>
          <div className="text-xs text-slate-500 mt-1">Combined across active modules</div>
        </div>
      </div>

      {/* Module Quick Controls */}
      <div className="flex flex-wrap gap-4">
        <button onClick={handleRunResumeAnalysis} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg transition shadow-md">
          ⚡ Run/Refresh Resume Analysis
        </button>
        <button onClick={handleSimulateAptitude} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg transition shadow-md">
          📝 Simulate Aptitude Test
        </button>
        <button 
          onClick={handleStartRealAIInterview} 
          disabled={startingInterview}
          className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold rounded-lg transition shadow-md flex items-center gap-2"
        >
          🎙️ {startingInterview ? 'Initializing AI Bot...' : 'Run Module 3 AI Interview'}
        </button>
        <button onClick={handleSimulateInterview} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm font-semibold rounded-lg transition shadow-md">
          ⚙️ Legacy Simulate
        </button>
        <button onClick={onResetProfile} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-semibold rounded-lg ml-auto transition">
          ✏️ Edit Profile & JD
        </button>
      </div>

      {/* Grid of 3 Separate Transparent Module Reports */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* 📄 Module 1: Resume Report */}
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 flex flex-col justify-between shadow-lg">
          <div>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-blue-400">1. Resume Analysis Report</h2>
              <span className="text-xs bg-blue-900/50 text-blue-300 px-2.5 py-1 rounded-md border border-blue-700">
                {resume_report ? `${resume_report.ats_score}% ATS Score` : 'Pending'}
              </span>
            </div>

            {resume_report ? (
              <div className="space-y-4 text-sm">
                <div className="bg-slate-900/70 p-3 rounded-lg">
                  <div className="text-xs text-slate-400 font-semibold mb-1">Matched Keywords:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(resume_report.keyword_matches?.matched || []).slice(0, 6).map((k, i) => (
                      <span key={i} className="bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded text-xs">
                        ✓ {k}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-900/70 p-3 rounded-lg">
                  <div className="text-xs text-slate-400 font-semibold mb-1">Identified Skill Gaps:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(resume_report.skill_gaps?.missing || []).slice(0, 4).map((k, i) => (
                      <span key={i} className="bg-rose-950 text-rose-300 border border-rose-800 px-2 py-0.5 rounded text-xs">
                        ✗ {k}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-400 font-semibold mb-1">Actionable Suggestions:</div>
                  <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                    {(resume_report.suggestions || []).map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="text-slate-500 text-sm italic py-8 text-center">
                Module not completed yet. Click "Run/Refresh Resume Analysis" to analyze.
              </div>
            )}
          </div>
        </div>

        {/* 📝 Module 2: Aptitude Report */}
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 flex flex-col justify-between shadow-lg">
          <div>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-emerald-400">2. Aptitude Test Report</h2>
              <span className="text-xs bg-emerald-900/50 text-emerald-300 px-2.5 py-1 rounded-md border border-emerald-700">
                {aptitude_report ? `${aptitude_report.total_score}% Score` : 'Pending'}
              </span>
            </div>

            {aptitude_report ? (
              <div className="space-y-4 text-sm">
                <div className="bg-slate-900/70 p-3 rounded-lg space-y-2">
                  <div className="text-xs text-slate-400 font-semibold">Section-wise Breakdown:</div>
                  {Object.entries(aptitude_report.section_scores || {}).map(([sec, val]) => (
                    <div key={sec} className="flex justify-between items-center text-xs">
                      <span className="capitalize text-slate-300">{sec}</span>
                      <span className="font-semibold text-emerald-400">{val}%</span>
                    </div>
                  ))}
                </div>

                <div>
                  <div className="text-xs text-slate-400 font-semibold mb-1">Strengths:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(aptitude_report.strengths || []).map((s, i) => (
                      <span key={i} className="bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded text-xs">
                        ★ {s}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-400 font-semibold mb-1">Weaknesses:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(aptitude_report.weaknesses || []).map((w, i) => (
                      <span key={i} className="bg-amber-950 text-amber-300 border border-amber-800 px-2 py-0.5 rounded text-xs">
                        ⚠️ {w}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-slate-500 text-sm italic py-8 text-center">
                Module not completed yet. Click "Simulate Aptitude Test" to complete.
              </div>
            )}
          </div>
        </div>

        {/* 🎙️ Module 3: Interview Report Card */}
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 flex flex-col justify-between shadow-lg">
          <div>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-purple-400">3. Interview Report</h2>
              <span className="text-xs bg-purple-900/50 text-purple-300 px-2.5 py-1 rounded-md border border-purple-700">
                {interview_report 
                  ? (interview_report.overall_score !== null && interview_report.overall_score !== undefined
                      ? `${interview_report.overall_score}/10 (${interview_report.mode.toUpperCase()})`
                      : `${interview_report.total_score}% (${interview_report.mode.toUpperCase()})`)
                  : 'Pending'}
              </span>
            </div>

            {interview_report ? (
              <div className="space-y-4 text-sm">
                {/* Score Summary */}
                <div className="bg-slate-900/70 p-3 rounded-lg flex items-center justify-between">
                  <div>
                    <div className="text-[10px] text-slate-400 font-semibold uppercase">Performance Score</div>
                    <div className="text-lg font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-cyan-400">
                      {interview_report.overall_score !== null && interview_report.overall_score !== undefined
                        ? `${interview_report.overall_score}/10`
                        : `${interview_report.total_score}%`}
                    </div>
                  </div>
                  <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                    interview_report.status === 'finished' 
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' 
                      : 'bg-amber-950 text-amber-300 border border-amber-800 animate-pulse'
                  }`}>
                    {interview_report.status === 'finished' ? 'Evaluated' : 'Evaluating...'}
                  </span>
                </div>

                {/* Feedback or Advice */}
                <div className="bg-slate-900/70 p-3 rounded-lg">
                  <div className="text-xs text-slate-400 font-semibold mb-1">Interviewer Feedback:</div>
                  <p className="text-xs text-slate-300 italic line-clamp-3">
                    {interview_report.advice || interview_report.feedback || "Evaluation completed."}
                  </p>
                </div>

                {/* Key Strengths / Suggestions Preview */}
                {((interview_report.strengths && interview_report.strengths.length > 0) || 
                  (interview_report.suggestions && interview_report.suggestions.length > 0)) && (
                  <div>
                    <div className="text-xs text-slate-400 font-semibold mb-1">Key Highlights:</div>
                    <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                      {(interview_report.strengths || interview_report.suggestions || []).slice(0, 2).map((s, i) => (
                        <li key={i} className="line-clamp-1">{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* View Detailed Report Button */}
                <button
                  onClick={() => onOpenInterviewReport && onOpenInterviewReport(sessionId)}
                  className="w-full mt-2 py-2.5 bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-600 hover:to-indigo-600 text-white text-xs font-bold rounded-lg transition shadow-md flex items-center justify-center gap-1.5"
                >
                  📊 Open Full Interview Report →
                </button>
              </div>
            ) : (
              <div className="text-slate-500 text-sm italic py-8 text-center space-y-3">
                <p>Module not completed yet.</p>
                <button
                  onClick={handleStartRealAIInterview}
                  disabled={startingInterview}
                  className="px-4 py-2 bg-purple-700 hover:bg-purple-600 text-white text-xs font-semibold rounded-lg transition shadow"
                >
                  {startingInterview ? 'Starting...' : 'Start AI Interview Now'}
                </button>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
