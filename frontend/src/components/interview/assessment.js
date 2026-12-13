export const title = 'Prep-Pilot Interview Assessment Report';
export const disclaimer = 'Scores are AI-generated and intended for practice.';

const validScore = value => Number.isFinite(value) && value >= 0 && value <= 10;
const score = value => validScore(value) ? `${value} / 10` : null;
const rows = entries => entries.filter(([, value]) => value != null && String(value).trim() !== '');
const answer = turn => (turn.answer ?? turn.transcript)?.trim();

function average(turns, field) {
  const values = turns.map(turn => turn[field]).filter(validScore);
  if (!values.length) return null;
  return score(Math.round(10 * values.reduce((sum, value) => sum + value, 0) / values.length) / 10);
}

function localTime(value) {
  if (!value) return null;
  // The backend stores UTC timestamps without a zone in SQLite.
  const date = new Date(/(Z|[+-]\d\d:\d\d)$/i.test(value) ? value : value + 'Z');
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
  });
}

function duration(seconds) {
  if (!Number.isInteger(seconds) || seconds < 0) return null;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours && `${hours} h`, minutes && `${minutes} min`, `${seconds % 60} s`].filter(Boolean).join(' ');
}

function feedback(turn) {
  return rows([
    ['Content', score(turn.content_score)],
    ['Content feedback', turn.content_reasoning],
    ['Communication', score(turn.comm_score)],
    ['Communication feedback', turn.comm_notes],
  ]);
}

// Both renderers use the same ordered turns, score denominators and optional fields.
export function assessment(report) {
  const header = rows([
    ['Candidate', report.candidate_name],
    ['Target role', report.target_role],
    [report.started_at ? 'Interview started' : 'Report completed', localTime(report.started_at ?? report.completed_at)],
    ['Mode', report.mode?.toLowerCase() === 'ai' ? 'AI interview' : report.mode],
    ['Duration', duration(report.duration_seconds)],
    ['Report ID', report.id > 0 ? report.id : null],
  ]);
  const questions = (report.per_question ?? [])
    .map(q => ({ ...q, follow_ups: (q.follow_ups ?? []).filter(answer) }))
    .filter(q => answer(q) || q.follow_ups.length)
    .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
  const turns = questions.flatMap(q => [q, ...q.follow_ups]).filter(answer);
  const summary = rows([
    ['Overall score', turns.length ? score(report.overall_score) ?? 'Not scored' : 'Not scored'],
    ['Answers', turns.length],
    ['Average content', average(turns, 'content_score')],
    ['Average communication', average(turns, 'comm_score')],
  ]);
  const sections = [
    ['Strengths', report.strengths],
    ['Areas to improve', report.weaknesses],
    ['Recommendations', [report.advice]],
  ].map(([label, items]) => [label, (items ?? []).filter(item => item?.trim())])
    .filter(([, items]) => items.length);

  const visual = rows([['Visual score', score(report.visual_score)]]);
  const speech = rows([['Speech score', score(report.speech_score)]]);
  const review = questions.map((q, i) => {
    const entries = [q, ...q.follow_ups].map((turn, j) => {
      if (!answer(turn)) return null;
      const label = j ? `Follow-up ${j}` : null;
      const ref = [`Q${i + 1}`, label].filter(Boolean).join(' · ');
      const v = turn.visual_metrics;
      const s = turn.speech_metrics;
      visual.push(...rows([
        [`${ref} · Visual score`, score(v?.score)],
        [`${ref} · Posture stability`, v?.posture_stability],
        [`${ref} · Face alignment`, Number.isFinite(v?.eye_contact_pct) ? `${v.eye_contact_pct}%` : null],
        [`${ref} · Gesture frequency`, v?.gesture_frequency],
      ]));
      speech.push(...rows([
        [`${ref} · Speech score`, score(s?.score)],
        [`${ref} · Words per minute`, s?.wpm],
        [`${ref} · Filler count`, s?.filler_count],
        [`${ref} · Pitch variation`, s?.pitch_variation],
      ]));
      return { label, probe: turn.probe_type, text: answer(turn), feedback: feedback(turn) };
    }).filter(Boolean);
    return { heading: q.question_text ? `${i + 1}. ${q.question_text}` : `Question ${i + 1}`, entries };
  });
  const metrics = [
    [turns.some(t => t.visual_metrics?.posture_stability != null) ? 'Posture and visual results' : 'Visual results', visual],
    ['Speech results', speech],
  ].filter(([, data]) => data.length);
  return { header, summary, sections, review, metrics,
    empty: turns.length ? null : 'The interview ended before any answers were recorded.' };
}
