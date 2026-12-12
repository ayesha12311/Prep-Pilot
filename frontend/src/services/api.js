const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';

/** Bearer token header for every protected endpoint (not used by register/login/forgot/reset).
 *  For FormData uploads pass nothing extra: the browser sets Content-Type itself. */
function authHeaders(extra = {}) {
  const token = localStorage.getItem('prep_pilot_token');
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

/** Fail fast instead of calling the API with a missing session id (e.g. auth still loading). */
function requireSession(sessionId) {
  if (sessionId === null || sessionId === undefined) {
    throw new Error('No active session yet. Please wait for login to finish.');
  }
  return sessionId;
}

function jsonPost(body) {
  return {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body)
  };
}

/** Shared fetch wrapper for practice endpoints. Keeps HTTP status on the error
 *  (404 = unknown question, 503 = LLM unavailable) so the UI can react. */
async function practiceRequest(path, options = {}, fallbackMsg = 'Request failed') {
  const res = await fetch(`${API_BASE_URL}${path}`, { ...options, headers: authHeaders(options.headers) });
  if (!res.ok) {
    let detail = fallbackMsg;
    try {
      const err = await res.json();
      if (err.detail) detail = typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail);
    } catch {}
    const error = new Error(detail);
    error.status = res.status;
    throw error;
  }
  return res.json();
}

/** Fail fast instead of calling an interview endpoint without an interview id. */
function requireInterview(interviewId) {
  if (interviewId === null || interviewId === undefined || interviewId === '') {
    throw new Error('No interview in progress. Please start the interview again.');
  }
  return interviewId;
}

/** Shared fetch wrapper for AI interview endpoints. Interview routes return
 *  { error, code } on 404 but { detail } on 401/422, so read both. Keeps HTTP
 *  status and the backend error code on the thrown error so the UI can react. */
async function interviewRequest(path, options = {}, fallbackMsg = 'Interview request failed') {
  const res = await fetch(`${API_BASE_URL}${path}`, { ...options, headers: authHeaders(options.headers) });
  if (!res.ok) {
    let detail = fallbackMsg;
    let code;
    try {
      const err = await res.json();
      const msg = err.error || err.detail;
      if (typeof msg === 'string') detail = msg;
      else if (Array.isArray(msg) && msg[0]?.msg) detail = msg[0].msg;
      else if (msg) detail = JSON.stringify(msg);
      code = err.code;
    } catch {}
    const error = new Error(detail);
    error.status = res.status;
    if (code) error.code = code;
    throw error;
  }
  return res.json();
}

export const api = {
  async register(email, password, fullName) {
    const res = await fetch(`${API_BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, full_name: fullName })
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Registration failed');
    return res.json();
  },

  async login(email, password) {
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Login failed');
    return res.json();
  },

  async forgotPassword(email) {
    const res = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Request failed');
    return res.json();
  },

  async resetPassword(token, newPassword) {
    const res = await fetch(`${API_BASE_URL}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, new_password: newPassword })
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Reset failed');
    return res.json();
  },

  async setupProfile(formData) {

    const res = await fetch(`${API_BASE_URL}/profile/setup`, {
      method: 'POST',
      headers: authHeaders(),
      body: formData
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Profile setup failed');
    return res.json();
  },

  /** Check whether profile has resume + JD before triggering analysis */
  async getResumeStatus(sessionId) {
    requireSession(sessionId);
    const res = await fetch(`${API_BASE_URL}/resume/status/${sessionId}`, { headers: authHeaders() });
    if (!res.ok) throw new Error((await res.json()).detail || 'Status check failed');
    return res.json();
  },

  /** Run the full resume analysis pipeline */
  async analyzeResume(sessionId, file = null) {
    requireSession(sessionId);
    const options = { method: 'POST', headers: authHeaders() };
    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      options.body = formData;
    }
    const res = await fetch(`${API_BASE_URL}/resume/analyze/${sessionId}`, options);
    if (!res.ok) {
      let detail = 'Resume analysis failed';
      try {
        const errData = await res.json();
        if (errData.detail) detail = errData.detail;
      } catch {}
      throw new Error(detail);
    }
    return res.json();
  },

  /** Retrieve a previously generated analysis report */
  async getResumeReport(sessionId) {
    requireSession(sessionId);
    const res = await fetch(`${API_BASE_URL}/resume/report/${sessionId}`, { headers: authHeaders() });
    if (!res.ok) throw new Error((await res.json()).detail || 'Report retrieval failed');
    return res.json();
  },

  async submitAptitude(sessionId, scores) {
    requireSession(sessionId);
    const res = await fetch(`${API_BASE_URL}/aptitude/submit/${sessionId}`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(scores)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Aptitude submission failed');
    return res.json();
  },

  async submitInterview(sessionId, interviewData) {
    requireSession(sessionId);
    const res = await fetch(`${API_BASE_URL}/interview/submit/${sessionId}`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(interviewData)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Interview submission failed');
    return res.json();
  },

  async getDashboard(sessionId) {
    requireSession(sessionId);
    const res = await fetch(`${API_BASE_URL}/dashboard/${sessionId}`, { headers: authHeaders() });
    if (!res.ok) throw new Error((await res.json()).detail || 'Dashboard fetch failed');
    return res.json();
  },

  async getProfile(sessionId) {
    requireSession(sessionId);
    const res = await fetch(`${API_BASE_URL}/profile/${sessionId}`, { headers: authHeaders() });
    if (!res.ok) {
      let detail;
      try {
        detail = (await res.json()).detail;
      } catch {
        // Non-JSON error body: fall back to the default message below
      }
      const error = new Error(detail || 'Profile fetch failed');
      error.status = res.status;
      throw error;
    }
    return res.json();
  },

  // --- MEMBER 1: APTITUDE QUESTION BANK APIS ---

  async getAptitudeQuestions(filters = {}) {
    const queryParams = new URLSearchParams();
    if (filters.category && filters.category !== 'All') queryParams.append('category', filters.category);
    if (filters.difficulty && filters.difficulty !== 'All') queryParams.append('difficulty', filters.difficulty);
    if (filters.role && filters.role !== 'All') queryParams.append('role', filters.role);
    if (filters.limit) queryParams.append('limit', filters.limit);
    if (filters.offset) queryParams.append('offset', filters.offset);

    const queryString = queryParams.toString() ? `?${queryParams.toString()}` : '';
    const res = await fetch(`${API_BASE_URL}/aptitude/questions${queryString}`, { headers: authHeaders() });
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to fetch aptitude questions');
    return res.json();
  },

  async getAptitudeQuestion(id) {
    const res = await fetch(`${API_BASE_URL}/aptitude/questions/${id}`, { headers: authHeaders() });
    if (!res.ok) throw new Error((await res.json()).detail || 'Question not found');
    return res.json();
  },

  async createAptitudeQuestion(data) {
    const res = await fetch(`${API_BASE_URL}/aptitude/questions`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to create question');
    return res.json();
  },

  async updateAptitudeQuestion(id, data) {
    const res = await fetch(`${API_BASE_URL}/aptitude/questions/${id}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to update question');
    return res.json();
  },

  async deleteAptitudeQuestion(id) {
    const res = await fetch(`${API_BASE_URL}/aptitude/questions/${id}`, {
      method: 'DELETE',
      headers: authHeaders()
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to delete question');
    return res.json();
  },

  async getRandomAptitudeQuestions(filters = {}) {
    const queryParams = new URLSearchParams();
    if (filters.category && filters.category !== 'All') queryParams.append('category', filters.category);
    if (filters.difficulty && filters.difficulty !== 'All') queryParams.append('difficulty', filters.difficulty);
    if (filters.role && filters.role !== 'All') queryParams.append('role', filters.role);
    if (filters.limit) queryParams.append('limit', filters.limit || 10);

    const queryString = queryParams.toString() ? `?${queryParams.toString()}` : '';
    const res = await fetch(`${API_BASE_URL}/aptitude/questions/random${queryString}`, { headers: authHeaders() });
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to fetch random aptitude questions');
    return res.json();
  },

  // --- MEMBER 2: TIMED TEST ENGINE & JD SELECTION APIS ---

  async startAptitudeTest({ sessionId, numQuestions = 10, difficulty = 'All', durationMinutes = 10, forceNew = false } = {}) {
    requireSession(sessionId);
    const res = await fetch(`${API_BASE_URL}/aptitude/test/start`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        session_id: sessionId,
        num_questions: numQuestions,
        difficulty: difficulty,
        duration_minutes: durationMinutes,
        force_new: forceNew
      })
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to start aptitude test');
    return res.json();
  },

  async getAptitudeTestSession(testSessionId) {
    const res = await fetch(`${API_BASE_URL}/aptitude/test/${testSessionId}`, { headers: authHeaders() });
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to fetch test session');
    return res.json();
  },

  async saveAptitudeTestAnswer(testSessionId, questionId, selectedOption) {
    const res = await fetch(`${API_BASE_URL}/aptitude/test/${testSessionId}/save-answer`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        question_id: String(questionId),
        selected_option: selectedOption
      })
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to save answer');
    return res.json();
  },

  async submitAptitudeTest(testSessionId, answers = {}) {
    const res = await fetch(`${API_BASE_URL}/aptitude/test/${testSessionId}/submit`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ answers })
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to submit aptitude test');
    return res.json();
  },

  // ---------- Aptitude Practice (Module 2, Member 4) ----------

  /** Start practice: returns questions WITHOUT correct answers.
   *  payload: { session_id, category, count?, difficulty?, role?, jd_text? } */
  async startPractice(payload) {
    requireSession(payload?.session_id);
    return practiceRequest('/aptitude/practice/start', jsonPost(payload), 'Could not start practice');
  },

  /** Submit one answer. payload: { session_id, question_id, selected_answer,
   *  time_taken_seconds?, mode: 'practice' | 'retry' }
   *  Returns { question_id, is_correct, correct_answer, explanation } */
  async submitPracticeAnswer(payload) {
    requireSession(payload?.session_id);
    return practiceRequest('/aptitude/practice/answer', jsonPost(payload), 'Could not submit answer');
  },

  /** Previously missed questions (options shuffled). */
  async getRetryQuestions(sessionId, { category, limit = 10 } = {}) {
    requireSession(sessionId);
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    params.set('limit', String(limit));
    return practiceRequest(
      `/aptitude/practice/retry/${sessionId}?${params.toString()}`,
      {},
      'Could not load retry questions'
    );
  },

  /** Category stats, weak/strong categories, recommendations. */
  async getPracticeAnalysis(sessionId) {
    requireSession(sessionId);
    return practiceRequest(`/aptitude/practice/analysis/${sessionId}`, {}, 'Could not load analysis');
  },

  /** Practice weak areas. payload: { session_id, count_per_category?, role?, jd_text? }
   *  Returns { weak_categories, recommendations, questions } */
  async practiceWeakAreas(payload) {
    requireSession(payload?.session_id);
    return practiceRequest('/aptitude/practice/weak', jsonPost(payload), 'Could not load weak-area practice');
  },

  // ---------- AI Bot Interview (Module 3, Person 4) ----------

  /** Start (or resume) an AI interview for the candidate's session.
   *  Returns { interview_id, session_id, mode, camera_opt_in, status, questions_count, message } */
  async startAIInterview(sessionId, cameraOptIn = false) {
    requireSession(sessionId);
    if (typeof sessionId === 'string' && !sessionId.trim()) {
      throw new Error('No active session yet. Please wait for login to finish.');
    }
    return interviewRequest(
      `/interview/ai/start/${sessionId}`,
      jsonPost({ camera_opt_in: Boolean(cameraOptIn) }),
      'Could not start the interview'
    );
  },

  /** Generated questions, ordered by order_index.
   *  Each: { id, interview_id, question_text, based_on, type, intent, expected_points, order_index } */
  async getAIQuestions(interviewId) {
    requireInterview(interviewId);
    return interviewRequest(`/interview/ai/${interviewId}/questions`, {}, 'Could not load interview questions');
  },

  /** Speech-to-text for one recorded answer. Returns { transcript, duration_sec, language } */
  async transcribeInterviewAudio(interviewId, audioBlob) {
    requireInterview(interviewId);
    if (!audioBlob) throw new Error('No audio was recorded.');
    const formData = new FormData();
    formData.append('audio', audioBlob, 'answer.webm');
    // No Content-Type header: the browser sets the multipart boundary.
    return interviewRequest(
      `/interview/ai/${interviewId}/transcribe`,
      { method: 'POST', body: formData },
      'Could not transcribe the answer'
    );
  },

  /** Submit one answer. answerData: { questionId, answerText?, audioBlob?, landmarks? }
   *  landmarks may be an object or a JSON string (only used if the camera was opted in).
   *  Returns { transcript, action: 'follow_up'|'next'|'repeat'|'end', ack, spoken_text, question_id, probe_type } */
  async submitInterviewAnswer(interviewId, { questionId, answerText, audioBlob, landmarks } = {}) {
    requireInterview(interviewId);
    if (questionId === null || questionId === undefined || questionId === '') {
      throw new Error('Missing question id for this answer.');
    }
    const formData = new FormData();
    formData.append('question_id', String(questionId));
    if (answerText) formData.append('answer_text', answerText);
    if (audioBlob) formData.append('audio', audioBlob, 'answer.webm');
    if (landmarks) {
      formData.append('landmarks', typeof landmarks === 'string' ? landmarks : JSON.stringify(landmarks));
    }
    // No Content-Type header: the browser sets the multipart boundary.
    return interviewRequest(
      `/interview/ai/${interviewId}/answer`,
      { method: 'POST', body: formData },
      'Could not submit the answer'
    );
  },

  /** Close the interview and generate its report (safe to call twice).
   *  Returns { interview_id, session_id, status, report_id, overall_score, message } */
  async finishAIInterview(interviewId) {
    requireInterview(interviewId);
    return interviewRequest(
      `/interview/ai/${interviewId}/finish`,
      { method: 'POST' },
      'Could not finish the interview'
    );
  }
};