// Stands in for the interview API when practising without the server.
// Nothing is sent anywhere and nothing is evaluated.
const SAMPLE_QUESTIONS = [
  'Tell me about yourself and your background.',
  'Describe a project you are proud of. What was your part in it?',
  'Tell me about a difficult bug you fixed. How did you find the cause?',
  'How do you decide between a SQL and a NoSQL database?',
  'Describe a time you disagreed with a teammate. What happened?',
  'Why are you interested in this role, and what do you want to learn next?'
].map((question_text, index) => ({ id: index + 1, order_index: index, type: 'sample', question_text }));

export const practiceService = {
  async getAIInterviewQuestions() {
    return SAMPLE_QUESTIONS;
  },
  async getAIInterviewTiming() {
    return null;
  },
  async transcribeInterviewAudio() {
    throw new Error('Recorded answers need the server. Type your answer or use voice typing.');
  },
  async submitInterviewAnswer(_interviewId, { answerText }) {
    return { action: 'next', transcript: answerText };
  },
  async finishAIInterview() {
    return { overall_score: null, message: 'Practice complete. Your answers were not sent anywhere or evaluated.' };
  }
};
