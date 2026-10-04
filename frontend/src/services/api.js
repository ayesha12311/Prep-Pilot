const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';

function jsonPost(body) {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  };
}

/** Shared fetch wrapper for practice endpoints. Keeps HTTP status on the error
 *  (404 = unknown question, 503 = LLM unavailable) so the UI can react. */
async function practiceRequest(path, options = {}, fallbackMsg = 'Request failed') {
  const res = await fetch(`${API_BASE_URL}${path}`, options);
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
      body: formData
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Profile setup failed');
    return res.json();
  },

  /** Check whether profile has resume + JD before triggering analysis */
  async getResumeStatus(sessionId = 1) {
    const res = await fetch(`${API_BASE_URL}/resume/status/${sessionId}`);
    if (!res.ok) throw new Error((await res.json()).detail || 'Status check failed');
    return res.json();
  },

  /** Run the full resume analysis pipeline */
  async analyzeResume(sessionId = 1, file = null) {
    const options = { method: 'POST' };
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
  async getResumeReport(sessionId = 1) {
    const res = await fetch(`${API_BASE_URL}/resume/report/${sessionId}`);
    if (!res.ok) throw new Error((await res.json()).detail || 'Report retrieval failed');
    return res.json();
  },

  async submitAptitude(sessionId = 1, scores) {
    const res = await fetch(`${API_BASE_URL}/aptitude/submit/${sessionId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(scores)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Aptitude submission failed');
    return res.json();
  },

  async submitInterview(sessionId = 1, interviewData) {
    const res = await fetch(`${API_BASE_URL}/interview/submit/${sessionId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(interviewData)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Interview submission failed');
    return res.json();
  },

  async getDashboard(sessionId = 1) {
    const res = await fetch(`${API_BASE_URL}/dashboard/${sessionId}`);
    if (!res.ok) throw new Error((await res.json()).detail || 'Dashboard fetch failed');
    return res.json();
  },

    async getProfile(sessionId = 1) {
    const res = await fetch(`${API_BASE_URL}/profile/${sessionId}`);
    if (!res.ok) throw new Error((await res.json()).detail || 'Profile fetch failed');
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
    const res = await fetch(`${API_BASE_URL}/aptitude/questions${queryString}`);
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to fetch aptitude questions');
    return res.json();
  },

  async getAptitudeQuestion(id) {
    const res = await fetch(`${API_BASE_URL}/aptitude/questions/${id}`);
    if (!res.ok) throw new Error((await res.json()).detail || 'Question not found');
    return res.json();
  },

  async createAptitudeQuestion(data) {
    const res = await fetch(`${API_BASE_URL}/aptitude/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to create question');
    return res.json();
  },

  async updateAptitudeQuestion(id, data) {
    const res = await fetch(`${API_BASE_URL}/aptitude/questions/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to update question');
    return res.json();
  },

  async deleteAptitudeQuestion(id) {
    const res = await fetch(`${API_BASE_URL}/aptitude/questions/${id}`, {
      method: 'DELETE'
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
    const res = await fetch(`${API_BASE_URL}/aptitude/questions/random${queryString}`);
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to fetch random aptitude questions');
    return res.json();
  },

  // --- MEMBER 2: TIMED TEST ENGINE & JD SELECTION APIS ---

  async startAptitudeTest({ sessionId = 1, numQuestions = 10, difficulty = 'All', durationMinutes = 10, forceNew = false } = {}) {
    const res = await fetch(`${API_BASE_URL}/aptitude/test/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
    const res = await fetch(`${API_BASE_URL}/aptitude/test/${testSessionId}`);
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to fetch test session');
    return res.json();
  },

  async saveAptitudeTestAnswer(testSessionId, questionId, selectedOption) {
    const res = await fetch(`${API_BASE_URL}/aptitude/test/${testSessionId}/save-answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers })
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Failed to submit aptitude test');
    return res.json();
  },

  // ---------- Aptitude Practice (Module 2, Member 4) ----------

  /** Start practice: returns questions WITHOUT correct answers.
   *  payload: { session_id, category, count?, difficulty?, role?, jd_text? } */
  async startPractice(payload) {
    return practiceRequest('/aptitude/practice/start', jsonPost(payload), 'Could not start practice');
  },

  /** Submit one answer. payload: { session_id, question_id, selected_answer,
   *  time_taken_seconds?, mode: 'practice' | 'retry' }
   *  Returns { question_id, is_correct, correct_answer, explanation } */
  async submitPracticeAnswer(payload) {
    return practiceRequest('/aptitude/practice/answer', jsonPost(payload), 'Could not submit answer');
  },

  /** Previously missed questions (options shuffled). */
  async getRetryQuestions(sessionId = 1, { category, limit = 10 } = {}) {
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
  async getPracticeAnalysis(sessionId = 1) {
    return practiceRequest(`/aptitude/practice/analysis/${sessionId}`, {}, 'Could not load analysis');
  },

  /** Practice weak areas. payload: { session_id, count_per_category?, role?, jd_text? }
   *  Returns { weak_categories, recommendations, questions } */
  async practiceWeakAreas(payload) {
    return practiceRequest('/aptitude/practice/weak', jsonPost(payload), 'Could not load weak-area practice');
  }
};