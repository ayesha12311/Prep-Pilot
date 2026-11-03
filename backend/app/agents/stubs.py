"""
Module 3 Agent Stubs for Foundation & Reports.
These stubs allow Persons 1, 2, 3, 4, 5 to develop and test concurrently against fixed,
schema-valid outputs without changing callers when real implementations are merged.
"""
from typing import Optional, List, Dict, Any
from app.agents.contracts import (
    QuestionItemSchema,
    DialogueDecisionSchema,
    TranscribeResultSchema,
    ContentEvaluationSchema,
    CommunicationEvaluationSchema,
    SpeechEvaluationSchema,
    VisualEvaluationSchema,
    ReportGenerationSchema,
    DialogueActionEnum,
    ProbeTypeEnum,
    QuestionTypeEnum
)


# ============================================================================
# Person 2: Question Generator Stub
# ============================================================================

def generate_questions(
    resume_json: Optional[Dict[str, Any]],
    job_description: str,
    role: str
) -> List[Dict[str, Any]]:
    """
    Generates 6-10 questions grounded in the resume and job description.
    Falls back to role + JD if resume_json is not provided.
    """
    role_name = role.strip() if role else "Software Engineer"
    questions = [
        {
            "question_text": f"Could you walk me through your engineering experience and how it aligns with the {role_name} position?",
            "based_on": "resume" if resume_json else "role",
            "type": QuestionTypeEnum.BEHAVIORAL.value,
            "intent": "Assess background, communication, and alignment with target role.",
            "expected_points": [
                "Clear career progression narrative",
                "Relevance to target job requirements",
                "Concise communication"
            ],
            "order_index": 0
        },
        {
            "question_text": "Describe the architecture of a complex project you built. What trade-offs did you make in technology choices?",
            "based_on": "resume" if resume_json else "job_description",
            "type": QuestionTypeEnum.TECHNICAL.value,
            "intent": "Evaluate system design knowledge and architectural reasoning.",
            "expected_points": [
                "High-level system topology",
                "Database and API choices",
                "Handling bottlenecks or scale"
            ],
            "order_index": 1
        },
        {
            "question_text": "How do you ensure data consistency, error handling, and transaction reliability in backend services?",
            "based_on": "job_description",
            "type": QuestionTypeEnum.TECHNICAL.value,
            "intent": "Verify backend reliability and database integrity concepts.",
            "expected_points": [
                "ACID properties or transactional boundaries",
                "Structured exception handling and logging",
                "Idempotency or retry mechanisms"
            ],
            "order_index": 2
        },
        {
            "question_text": "Tell me about a time you identified and resolved a severe performance bottleneck or bug under pressure.",
            "based_on": "resume" if resume_json else "behavioral",
            "type": QuestionTypeEnum.BEHAVIORAL.value,
            "intent": "Evaluate problem-solving methodology and debugging under constraints.",
            "expected_points": [
                "Identification of root cause with metrics/profiling",
                "Systematic resolution steps",
                "Retrospective/prevention measures"
            ],
            "order_index": 3
        },
        {
            "question_text": "How do you approach API security, authentication, and authorization when designing external endpoints?",
            "based_on": "job_description",
            "type": QuestionTypeEnum.TECHNICAL.value,
            "intent": "Test security fundamentals like JWT, OAuth2, and input validation.",
            "expected_points": [
                "Token-based auth (JWT / OAuth2)",
                "Role-based access control (RBAC)",
                "Input sanitization and rate limiting"
            ],
            "order_index": 4
        },
        {
            "question_text": "Where do you see your technical specializations evolving over the next two years?",
            "based_on": "role",
            "type": QuestionTypeEnum.BEHAVIORAL.value,
            "intent": "Assess growth mindset and career trajectory.",
            "expected_points": [
                "Realistic learning goals",
                "Curiosity about modern architectures",
                "Self-directed learning habits"
            ],
            "order_index": 5
        }
    ]
    # Validate each item through QuestionItemSchema
    return [QuestionItemSchema(**q).model_dump() for q in questions]


# ============================================================================
# Person 2: Dialogue Agent Stub
# ============================================================================

def decide_next(
    question: Dict[str, Any],
    answer: str,
    history: List[Dict[str, Any]],
    context: Dict[str, Any],
    follow_up_depth: int
) -> Dict[str, Any]:
    """
    Decides whether to follow up, move to the next question, repeat, or end the interview.
    Enforces follow_up_depth limit (2-3 max per question).
    """
    answer_text = (answer or "").strip().lower()

    if "repeat" in answer_text or "didn't hear" in answer_text:
        return DialogueDecisionSchema(
            action=DialogueActionEnum.REPEAT,
            probe_type=None,
            ack="Certainly, let me repeat the question for you.",
            spoken_text=question.get("question_text", "")
        ).model_dump()

    if follow_up_depth >= 2 or len(history) >= 12:
        return DialogueDecisionSchema(
            action=DialogueActionEnum.NEXT,
            probe_type=None,
            ack="Thank you, that gives a clear picture.",
            spoken_text="Let's move on to the next topic."
        ).model_dump()

    # If answer is short or vague, trigger a clarification probe
    if len(answer.split()) < 15:
        return DialogueDecisionSchema(
            action=DialogueActionEnum.FOLLOW_UP,
            probe_type=ProbeTypeEnum.CLARIFY,
            ack="I see.",
            spoken_text="Could you elaborate a bit more on the specific implementation steps you took?"
        ).model_dump()

    # Default: move to next question
    return DialogueDecisionSchema(
        action=DialogueActionEnum.NEXT,
        probe_type=None,
        ack="Got it, that makes sense.",
        spoken_text="Moving forward to the next question."
    ).model_dump()


# ============================================================================
# Person 3: Speech-to-Text (STT) Stub
# ============================================================================

def transcribe(audio_path: str) -> Dict[str, Any]:
    """
    Transcribes audio into text. In real implementation uses faster-whisper.
    """
    return TranscribeResultSchema(
        transcript="In my previous project, I designed the RESTful microservices and optimized the PostgreSQL database queries to handle high concurrency.",
        duration_sec=14.5,
        language="en"
    ).model_dump()


# ============================================================================
# Person 1: Content Evaluator Stub
# ============================================================================

def evaluate_content(
    question: str,
    answer: str,
    expected_points: List[str]
) -> Dict[str, Any]:
    """
    Evaluates technical and factual correctness against expected_points (0.0 to 10.0).
    """
    if not answer or not answer.strip():
        return ContentEvaluationSchema(
            score=0.0,
            reasoning="Candidate provided no answer."
        ).model_dump()

    return ContentEvaluationSchema(
        score=8.5,
        reasoning="Strong coverage of technical architecture concepts, database indexing, and API lifecycle."
    ).model_dump()


# ============================================================================
# Person 1: Communication Evaluator Stub
# ============================================================================

def evaluate_communication(answer: str) -> Dict[str, Any]:
    """
    Evaluates structure, clarity, and articulation (0.0 to 10.0).
    """
    if not answer or not answer.strip():
        return CommunicationEvaluationSchema(
            score=0.0,
            notes="No response detected."
        ).model_dump()

    return CommunicationEvaluationSchema(
        score=8.0,
        notes="Well-structured response following STAR approach with clear technical terminology."
    ).model_dump()


# ============================================================================
# Person 1: Speech Evaluator Stub
# ============================================================================

def evaluate_speech(audio_path: str, transcript: str) -> Dict[str, Any]:
    """
    Computes objective acoustic and prosodic measures (WPM, filler count, pitch variation).
    Descriptive measures, not moral quality judgments.
    """
    word_count = len(transcript.split()) if transcript else 0
    wpm = round((word_count / 15.0) * 60, 1) if word_count > 0 else 0.0

    return SpeechEvaluationSchema(
        score=7.8,
        wpm=wpm if wpm > 0 else 135.0,
        filler_count=2,
        pitch_variation=24.5
    ).model_dump()


# ============================================================================
# Person 1: Visual Evaluator Stub
# ============================================================================

def evaluate_visual(landmarks: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """
    Behavioral measurements from MediaPipe landmark stream.
    Returns None if camera was not opted in.
    Never infers emotions or personality traits.
    """
    if not landmarks or not landmarks.get("opted_in", False):
        return None

    return VisualEvaluationSchema(
        score=8.2,
        eye_contact_pct=84.0,
        posture_stability=91.5,
        gesture_frequency=12.0
    ).model_dump()


# ============================================================================
# Person 1: Report Agent Stub
# ============================================================================

def generate_report(per_question_results: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Synthesizes overall report from all per-question evaluator results.
    Compatible with Module 4 (Human Interview) report schema.
    """
    # Calculate average score across questions if results exist
    scores = []
    for q in per_question_results:
        cs = q.get("content_score")
        if cs is not None:
            scores.append(cs)
        comms = q.get("comm_score")
        if comms is not None:
            scores.append(comms)

    avg_score = round(sum(scores) / len(scores), 1) if scores else 8.2

    return ReportGenerationSchema(
        overall_score=avg_score,
        strengths=[
            "Demonstrates solid grasp of backend architecture and database scaling principles.",
            "Communicates complex technical trade-offs with structured, STAR-method answers.",
            "Maintains consistent delivery pace and professional presentation throughout."
        ],
        weaknesses=[
            "Could provide more precise system metrics (QPS, p99 latency) when discussing production projects.",
            "Slight reliance on filler phrases during initial formulation of open-ended scenarios."
        ],
        advice="Practice formulating answers by stating high-level architecture first, followed by concrete performance metrics and specific testing strategies."
    ).model_dump()
