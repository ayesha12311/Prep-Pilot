import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { api } from '../../../services/api';
import { useAuth } from '../../../context/AuthContext';
import { ThemeProvider } from '../../../context/ThemeContext';
import AppLayout from '../AppLayout';
import UnifiedDashboard from '../../dashboard/UnifiedDashboard';
import ResumeStudioPage from '../../resume/ResumeStudioPage';

vi.mock('../../../context/AuthContext', () => ({ useAuth: vi.fn() }));

const scores = value => ({ resume_report: { ats_score: value }, completed_modules_count: 1, overall_readiness_score: value });
const empty = { completed_modules_count: 0, overall_readiness_score: 0 };
const sidebar = () => within(screen.getByRole('complementary'));

beforeEach(() => {
  useAuth.mockReturnValue({ sessionId: 42 });
  vi.spyOn(api, 'getDashboard').mockResolvedValue(empty);
  vi.spyOn(api, 'getInterviewReport').mockResolvedValue(null);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function app(path = '/dashboard', quizPage = <Link to="/aptitude/report">Finish quiz</Link>) {
  return (
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<UnifiedDashboard sessionId={42} />} />
          <Route path="/resume" element={<ResumeStudioPage sessionId={42} />} />
          <Route path="/aptitude/quiz" element={quizPage} />
          <Route path="/setup" element={<p>Setup page</p>} />
          <Route path="/aptitude/report" element={<p>Report</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

const button = name => screen.getByRole('button', { name });

it('switches between dropdowns and toggles the active one off', async () => {
  render(app('/aptitude/quiz'));
  await sidebar().findByText('Not started');
  const bell = button('Notifications');
  const copilot = button('AI Copilot');
  fireEvent.click(bell);
  screen.getByRole('heading', { name: 'Notifications' });
  expect(bell.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(copilot);
  expect(bell.getAttribute('aria-expanded')).toBe('false');
  expect(copilot.getAttribute('aria-expanded')).toBe('true');
  expect(screen.queryByText('No notifications yet')).toBeNull();
  screen.getByText('Not available yet');
  fireEvent.click(copilot);
  expect(copilot.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByText('Not available yet')).toBeNull();
});

it.each(['Notifications', 'AI Copilot'])('dismisses %s on outside click, Escape and X', async name => {
  render(app('/aptitude/quiz'));
  await sidebar().findByText('Not started');
  const trigger = button(name);
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('heading', { name }));
  screen.getByRole('region', { name });
  fireEvent.click(screen.getByRole('main'));
  expect(screen.queryByRole('region', { name })).toBeNull();
  fireEvent.click(trigger);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('region', { name })).toBeNull();
  expect(document.activeElement).toBe(trigger);
  fireEvent.click(trigger);
  fireEvent.click(button('Close ' + name));
  expect(screen.queryByRole('region', { name })).toBeNull();
});

it('closes on route change without an outside click', async () => {
  let navigate;
  function Quiz() {
    navigate = useNavigate();
    return null;
  }
  render(app('/aptitude/quiz', <Quiz />));
  await sidebar().findByText('Not started');
  fireEvent.click(button('Notifications'));
  screen.getByText('No notifications yet');
  act(() => navigate('/aptitude/report'));
  await screen.findByText('Report');
  expect(screen.queryByText('No notifications yet')).toBeNull();
});

it('navigates from a Copilot shortcut and closes the dropdown', async () => {
  render(app('/aptitude/quiz'));
  await sidebar().findByText('Not started');
  fireEvent.click(button('AI Copilot'));
  fireEvent.click(button('Edit Profile & JD'));
  await screen.findByText('Setup page');
  expect(screen.queryByText('Not available yet')).toBeNull();
});

it('uses the signed-in name and clears it when the next account has no name', async () => {
  useAuth.mockReturnValue({ sessionId: 42, user: { full_name: ' Priya Rao ' } });
  const view = render(app('/aptitude/quiz'));
  screen.getByText('Priya Rao');
  useAuth.mockReturnValue({ sessionId: 43, user: { full_name: '   ' } });
  view.rerender(app('/aptitude/quiz'));
  await sidebar().findByText('Not started');
  screen.getByText('User');
  expect(document.body.textContent).not.toMatch(/Priya Rao|Alex Morgan/);
});

it('opens empty notifications without an unread badge or sample alerts', async () => {
  render(app('/aptitude/quiz'));
  await sidebar().findByText('Not started');
  const bell = screen.getByRole('button', { name: 'Notifications' });
  expect(bell.querySelector('span')).toBeNull();
  fireEvent.click(bell);
  screen.getByText('No notifications yet');
  expect(document.body.textContent).not.toMatch(/Resume ATS Scanned|88%|AI Suggestion Ready|Verbal reasoning/);
  fireEvent.click(bell);
  expect(screen.queryByText('No notifications yet')).toBeNull();
});

it('keeps Copilot shortcuts without claiming live services or personalized advice', async () => {
  render(app('/aptitude/quiz'));
  await sidebar().findByText('Not started');
  fireEvent.click(screen.getByRole('button', { name: 'AI Copilot' }));
  screen.getByText('Not available yet');
  screen.getByRole('button', { name: 'Open Resume Analysis' });
  screen.getByRole('button', { name: 'Edit Profile & JD' });
  expect(document.body.textContent).not.toMatch(/AI Active|Assistant Online|Software Engineer|system design|Systems Operational/i);
});

it('shares one backend response with the dashboard and preserves decimals', async () => {
  api.getDashboard.mockResolvedValue(scores(63.27));
  render(app());
  await sidebar().findByText('63%');
  expect(within(screen.getByRole('main')).getAllByText('63.27%')).toHaveLength(2);
  sidebar().getByText('Based on 1 of 3 modules');
  expect(sidebar().getByRole('progressbar').firstChild.style.width).toBe('63%');
  expect(api.getDashboard).toHaveBeenCalledTimes(1);
});

it('shows neither percentage nor benchmark for an empty account', async () => {
  render(app());
  await sidebar().findByText('Not started');
  expect(sidebar().queryByRole('progressbar')).toBeNull();
  expect(screen.getByRole('complementary').textContent).not.toMatch(/%|benchmark/);
});

it('refreshes on result navigation and preserves a real zero', async () => {
  api.getDashboard.mockResolvedValueOnce(empty).mockResolvedValue(scores(0));
  render(app('/aptitude/quiz'));
  await sidebar().findByText('Not started');
  fireEvent.click(screen.getByText('Finish quiz'));
  await sidebar().findByText('0%');
});

it('clears the previous value during refresh and on failure', async () => {
  api.getDashboard.mockResolvedValueOnce(scores(61)).mockRejectedValueOnce(new Error('offline'));
  render(app('/aptitude/quiz'));
  await sidebar().findByText('61%');
  fireEvent.click(screen.getByText('Finish quiz'));
  expect(sidebar().queryByRole('progressbar')).toBeNull();
  await sidebar().findByText('Unavailable');
  expect(sidebar().queryByText(/%/)).toBeNull();
});

it('resets for a different login and ignores late responses from older sessions', async () => {
  let resolveOld;
  api.getDashboard.mockResolvedValueOnce(scores(70))
    .mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }));
  const view = render(app('/aptitude/quiz'));
  await sidebar().findByText('70%');
  useAuth.mockReturnValue({ sessionId: 43 });
  view.rerender(app('/aptitude/quiz'));
  expect(sidebar().queryByText(/%/)).toBeNull();
  useAuth.mockReturnValue({ sessionId: 44 });
  view.rerender(app('/aptitude/quiz'));
  await sidebar().findByText('Not started');
  expect(api.getDashboard).toHaveBeenLastCalledWith(44);
  await act(async () => resolveOld(scores(91)));
  expect(sidebar().queryByText(/%/)).toBeNull();
});

it('refreshes after a successful resume analysis without navigation', async () => {
  vi.spyOn(api, 'getResumeStatus').mockResolvedValue({ has_resume: true });
  vi.spyOn(api, 'getResumeReport').mockRejectedValue(Object.assign(new Error('No report'), { status: 404 }));
  vi.spyOn(api, 'analyzeResume').mockResolvedValue({ ats_score: 81 });
  api.getDashboard.mockResolvedValueOnce(empty).mockResolvedValue(scores(68));
  render(app('/resume'));
  await sidebar().findByText('Not started');
  const analyse = await screen.findByText('Analyse resume');
  expect(analyse.disabled).toBe(true);
  fireEvent.drop(screen.getByText('Upload your resume'), {
    dataTransfer: { files: [new File(['pdf'], 'resume.pdf')] },
  });
  fireEvent.click(analyse);
  await sidebar().findByText('68%');
  expect(api.getDashboard).toHaveBeenCalledTimes(2);
});

it.each([[49, 'Needs improvement'], [50, 'Fair'], [74, 'Fair'], [75, 'Strong']])(
  'shows the verdict for %i and a single copy of each suggestion',
  async (score, verdict) => {
    vi.spyOn(api, 'getResumeStatus').mockResolvedValue({ has_resume: true });
    vi.spyOn(api, 'getResumeReport').mockResolvedValue({
      ats_score: score,
      skill_gaps: { matched: ['SQL'], missing: ['Python'] },
      suggestions: ['Describe your project.', 'Describe your project.'],
    });
    render(app('/resume'));
    await screen.findByText(verdict);
    screen.getByText(/1 of 2 matched/);
    screen.getByText('Describe your project.');
    expect(screen.queryByText('Target Role & JD')).toBeNull();
  },
);

it.each(['light', 'dark'])('handles the upload and saved analysis flow in %s mode', async theme => {
  localStorage.setItem('prep_pilot_theme', theme);
  const page = () => <ThemeProvider>{app('/resume')}</ThemeProvider>;
  const report = { ats_score: 81, skill_gaps: { matched: ['Python'] } };
  const missing = Object.assign(new Error('No saved result'), { status: 404 });
  vi.spyOn(api, 'getResumeStatus').mockResolvedValue({ has_resume: false, has_jd: true, target_role: 'Engineer' });
  vi.spyOn(api, 'getResumeReport').mockRejectedValueOnce(missing).mockResolvedValue(report);
  // A stale aggregate without any saved report should never display a score.
  api.getDashboard.mockResolvedValueOnce({ ...empty, completed_modules_count: 1 }).mockResolvedValue(scores(81));
  let finish;
  vi.spyOn(api, 'analyzeResume').mockRejectedValueOnce(new Error('Unreadable file'))
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));

  const view = render(page());
  const title = 'Upload your resume';
  const run = 'Analyse resume';
  await screen.findByText(title);
  expect(document.documentElement.classList.contains(theme)).toBe(true);
  sidebar().getByText('Not started');
  expect(sidebar().queryByText(/Based on/)).toBeNull();
  expect(screen.queryByText(/Make Your Resume/)).toBeNull();
  expect(button(run).disabled).toBe(true);
  const pdf = new File(['pdf'], 'resume.pdf');
  fireEvent.drop(screen.getByText('Upload your resume'), { dataTransfer: { files: [pdf] } });
  fireEvent.click(button(run));
  await screen.findByText('Unreadable file');
  screen.getByText('resume.pdf');
  fireEvent.click(button('Remove'));
  expect(button(run).disabled).toBe(true);
  expect(screen.queryByText(/Make Your Resume/)).toBeNull();
  const docx = new File(['docx'], 'updated.docx');
  fireEvent.change(view.container.querySelector('input[type=file]'), { target: { files: [docx] } });
  fireEvent.click(button(run));
  screen.getByText(/Uploading and analysing/);
  expect(api.analyzeResume).toHaveBeenLastCalledWith(42, docx);
  await act(async () => finish(report));
  await screen.findByText(/Make Your Resume/);
  await sidebar().findByText('Based on 1 of 3 modules');
  expect(screen.queryByText(title)).toBeNull();
  fireEvent.click(button('Upload new resume'));
  screen.getByText(title);
  expect(button(run).disabled).toBe(true);
  expect(screen.queryByText(/Make Your Resume/)).toBeNull();

  view.unmount();
  render(page());
  await screen.findByText(/Make Your Resume/);
  screen.getByText('Resume score');
  expect(screen.queryByText(title)).toBeNull();
  expect(api.analyzeResume).toHaveBeenCalledTimes(2);
  localStorage.removeItem('prep_pilot_theme');
});

it.each(['light', 'dark'])('shows one resume details tab at a time in %s mode', async theme => {
  localStorage.setItem('prep_pilot_theme', theme);
  vi.spyOn(api, 'getResumeStatus').mockResolvedValue({ has_resume: true });
  vi.spyOn(api, 'getResumeReport').mockResolvedValue({
    ats_score: 82,
    parsed_skills: ['SQLite'],
    skill_gaps: { matched: ['SQL'], category_breakdown: { Databases: { coverage_percentage: 100 } } },
    parsed_experience: [{ role: 'Engineer', company: 'Example', bullets: ['One', 'Two', 'Three'] }],
    projects: [{ title: 'Task tracker', bullets: ['Built a queue'] }],
    parsed_education: [{ degree: 'B.Tech', institution: 'Central College', score: '8.04' }],
    certifications: ['Analytics course'],
    analysis_metadata: {
      actions: [{ title: 'Include a contact number', advice: 'Add your number if available.', part: 'Completeness' }],
      quality_checks: [{ label: 'Email', passed: true }, { label: 'Phone', passed: false }],
      skill_groups: { Databases: ['SQLite'] },
    },
  });
  render(<ThemeProvider>{app('/resume')}</ThemeProvider>);
  await screen.findByText('Include a contact number');
  screen.getByText('100%');
  const panel = () => within(screen.getByRole('tabpanel'));
  const select = name => fireEvent.click(screen.getByRole('tab', { name }));
  panel().getByText('SQLite');
  select('Experience');
  expect(panel().queryByText('SQLite')).toBeNull();
  panel().getByText('Two');
  expect(panel().queryByText('Three')).toBeNull();
  fireEvent.click(button('Show more'));
  panel().getByText('Three');
  fireEvent.click(button('Show less'));
  expect(panel().queryByText('Three')).toBeNull();
  select('Projects');
  panel().getByText('Task tracker');
  select('Education');
  panel().getByText('Central College');
  panel().getByText('8.04');
  select('Certifications');
  panel().getByText('Analytics course');
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Certifications' }), { key: 'ArrowRight' });
  panel().getByText('Pass');
  panel().getByText('Fail');
  localStorage.removeItem('prep_pilot_theme');
});

it.each(['light', 'dark'])('preserves report evidence, issues and coverage in %s mode', async theme => {
  localStorage.setItem('prep_pilot_theme', theme);
  const issue = { type: 'missing_section', severity: 'warning', section: 'education', message: 'Education was not found.' };
  vi.spyOn(api, 'getResumeStatus').mockResolvedValue({ has_resume: true });
  vi.spyOn(api, 'getResumeReport').mockResolvedValue({
    ats_score: 70,
    skill_gaps: { matched: ['SQL'], missing: ['Redis'], category_breakdown: {
      Databases: { coverage_percentage: 50, matched: 1, missing: 1, skills: ['SQL', 'Redis'] },
    } },
    resume_issues: [issue],
    keyword_matches: { matched: ['queries'], missing: ['indexes'] },
    parsed_education: [{ raw_line: 'B.Tech', field: 'Computing', institution: 'Example College', year: '2024' }],
    analysis_metadata: {
      summary: 'Database developer', contact_info: { phone: '5551234567', email: 'test@example.com', links: ['github.com/example'] },
      additional_sections: { publications: 'Research notes' },
      recommendation: { strength: 'Wrote 12 queries.', gap: 'One database requirement is missing.', first: 'Review prior projects.' },
      min_years_experience: 0, qualification_requirements: ['Degree'],
      quality_checks: [{ label: 'Education', passed: false, ...issue }, { label: 'Email', passed: true, message: 'Contact email found.' }],
    },
  });
  render(<ThemeProvider>{app('/resume')}</ThemeProvider>);
  await screen.findByText('Recommendation');
  screen.getByText('Wrote 12 queries.');
  screen.getByText('One database requirement is missing.');
  screen.getByText('Review prior projects.');
  function tab(name) {
    fireEvent.click(screen.getByRole('tab', { name }));
    return within(screen.getByRole('tabpanel'));
  }
  const profile = tab('Profile');
  profile.getByText('Database developer');
  profile.getByText('test@example.com');
  profile.getByText('5551234567');
  expect(profile.getByRole('link').getAttribute('href')).toBe('https://github.com/example');
  const checks = tab('Checks');
  checks.getByText(/1 of 2 checks passed/);
  checks.getByText(/warning.*Section: education/);
  checks.getByText(issue.message);
  checks.getByText('Contact email found.');
  const role = tab('Role match');
  role.getByText(/1 matched .*1 missing/);
  role.getByText('50%');
  role.getByText('queries');
  role.getByText('indexes');
  role.getByText('0 years');
  role.getByText('Degree');
  tab('Education').getByText('Field of study: Computing');
  tab('Other sections').getByText('Research notes');
  localStorage.removeItem('prep_pilot_theme');
});

it.each(['light', 'dark'])('validates uploaded files and supports removal in %s mode', async theme => {
  localStorage.setItem('prep_pilot_theme', theme);
  vi.spyOn(api, 'getResumeStatus').mockResolvedValue({ has_resume: true, has_jd: true, target_role: 'Designer' });
  vi.spyOn(api, 'getResumeReport').mockRejectedValue(Object.assign(new Error(), { status: 404 }));
  api.getDashboard.mockResolvedValue({ ...empty, job_description: 'Design applications' });
  const view = render(<ThemeProvider>{app('/resume')}</ThemeProvider>);
  await screen.findByText('Upload your resume');
  screen.getByText('Designer');
  expect(button('View job description').disabled).toBe(false);
  const input = view.container.querySelector('input[type=file]');
  const pick = file => fireEvent.change(input, { target: { files: [file] } });
  const browse = button('Browse file');
  const open = vi.spyOn(input, 'click');
  fireEvent.click(browse);
  expect(open).toHaveBeenCalledOnce();
  pick(new File(['data'], 'wrong.doc'));
  screen.getByText('Choose a PDF or DOCX file.');
  expect(button('Analyse resume').disabled).toBe(true);
  const limit = 5 * 1024 * 1024;
  pick(new File([new Uint8Array(limit + 1)], 'large.pdf'));
  screen.getByText(/File too large/);
  expect(button('Analyse resume').disabled).toBe(true);
  fireEvent.dragOver(browse);
  screen.getByText('Drop your resume here');
  fireEvent.drop(browse, { dataTransfer: { files: [new File([new Uint8Array(limit)], 'accepted.PDF')] } });
  screen.getByText('accepted.PDF');
  screen.getByText('5.0 MB');
  expect(button('Analyse resume').disabled).toBe(false);
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(button('Remove'));
  screen.getByText('Upload your resume');
  expect(button('Analyse resume').disabled).toBe(true);
  localStorage.removeItem('prep_pilot_theme');
});
