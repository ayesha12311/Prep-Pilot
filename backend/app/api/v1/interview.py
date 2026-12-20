from fastapi import APIRouter, BackgroundTasks, Depends, UploadFile, File, Form, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from contextlib import contextmanager
from typing import List, Optional, Dict, Any
from datetime import datetime
import asyncio
import logging
import os
import tempfile

from app.api.deps import get_current_user, get_owned_session
from app.core.database import get_db
from app.models.user import User
from app.models.session import Session as CandidateSession
from app.models.profile import CandidateProfile
from app.models.interview import InterviewSession, InterviewQuestion, InterviewAnswer
from app.models.interview_report import InterviewReport
from app.services.interview_reports import report_response, select_attempt
from app.models.interviewer_availability import InterviewerAvailability

from app.schemas.interview import (
    InterviewStartRequest,
    InterviewStartResponse,
    InterviewTimingResponse,
    QuestionResponse,
    TranscribeResponse,
    AnswerSubmitResponse,
    InterviewFinishResponse,
    InterviewReportResponse,
    InterviewAssessmentResponse,
    InterviewReportCreate,
    SlotBookingRequest,
    APIErrorResponse,
)

from app.agents import evaluate_content, evaluate_communication, evaluate_speech, evaluate_visual
from app.agents.contracts import QuestionItemSchema
from app.agents.dialogue_agent import decide_next
from app.agents.question_generator import generate_questions
from app.agents.report_agent import generate_report
from app.services.interview_orchestrator import (
    OrchestratorError,
    compute_interview_timing,
    interview_finish_lock,
    process_interview_answer,
    wait_for_interview_evaluations,
)
from app.services.stt_service import transcribe as transcribe_audio_file, STTError

transcribe = transcribe_audio_file

router = APIRouter(prefix="/interview", tags=["Interview Module"])
logger = logging.getLogger(__name__)


# ============================================================================
# HELPERS: CONSISTENT API ERRORS & OWNERSHIP CHECKS
# ============================================================================

def api_error(status_code: int, message: str, code: str) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"error": message, "code": code},
    )


def _finished_interview_error() -> JSONResponse:
    return api_error(
        status.HTTP_409_CONFLICT,
        "This interview has already finished. Start a new interview to continue.",
        "INTERVIEW_FINISHED",
    )


@contextmanager
def _temporary_audio(content: bytes):
    """Close before processing so decoders can reopen the file on Windows."""
    temp = tempfile.NamedTemporaryFile(mode="wb", suffix=".webm", prefix="prep_pilot_", delete=False)
    path = temp.name
    try:
        with temp:
            temp.write(content)
        yield path
    finally:
        try:
            os.remove(path)
        except FileNotFoundError:
            pass  # Already removed.
        except OSError:
            # Exception details can include the user's local path.
            logger.warning("Could not delete temporary interview audio file.")


def _get_owned_candidate_session(session_id: int, user: User, db: Session) -> Optional[CandidateSession]:
    session = db.query(CandidateSession).filter(CandidateSession.id == session_id).first()
    if not session or session.user_id != user.id:
        return None
    return session


def _get_owned_interview(interview_id: int, user: User, db: Session) -> Optional[InterviewSession]:
    interview = db.query(InterviewSession).filter(InterviewSession.id == interview_id).first()
    if not interview:
        return None
    parent = db.query(CandidateSession).filter(CandidateSession.id == interview.session_id).first()
    if not parent or parent.user_id != user.id:
        return None
    return interview


# ============================================================================
# MODULE 3 ENDPOINT A: START AN AI INTERVIEW
# POST /api/v1/interview/ai/start/{session_id}
# ============================================================================

@router.post(
    "/ai/start/{session_id}",
    response_model=InterviewStartResponse,
    responses={
        404: {"model": APIErrorResponse},
        400: {"model": APIErrorResponse},
        503: {"model": APIErrorResponse},
    },
)
def start_ai_interview(
    session_id: int,
    request: Optional[InterviewStartRequest] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Validates owned candidate session, creates or resumes an AI interview session,
    persists generated questions, and returns the real interview_id.
    """
    session = _get_owned_candidate_session(session_id, user, db)
    if not session:
        return api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Session with ID {session_id} not found.",
            code="SESSION_NOT_FOUND",
        )

    camera_opt_in = request.camera_opt_in if request else False

    profile = db.query(CandidateProfile).filter(CandidateProfile.session_id == session_id).first()
    if not profile:
        return api_error(
            status_code=status.HTTP_400_BAD_REQUEST,
            message="Complete the candidate profile before starting an AI interview.",
            code="PROFILE_REQUIRED",
        )
    if not (profile.job_description or "").strip():
        return api_error(
            status_code=status.HTTP_400_BAD_REQUEST,
            message="Add a job description to the candidate profile before starting an AI interview.",
            code="JOB_DESCRIPTION_REQUIRED",
        )

    active_interviews = (
        db.query(InterviewSession)
        .filter(
            InterviewSession.session_id == session_id,
            InterviewSession.mode == "ai",
            InterviewSession.status == "in_progress",
        )
        .order_by(InterviewSession.id.desc())
        .all()
    )

    now_utc = datetime.utcnow()
    existing_active = None
    expired_updated = False
    existing_timing = None
    for candidate_interview in active_interviews:
        candidate_timing = compute_interview_timing(candidate_interview, now=now_utc)
        if candidate_timing["is_expired"]:
            candidate_interview.status = "finished"
            candidate_interview.ended_at = candidate_interview.ended_at or now_utc
            expired_updated = True
        elif existing_active is None:
            existing_active = candidate_interview
            existing_timing = candidate_timing

    if expired_updated:
        db.commit()

    if existing_active:
        existing_q_count = (
            db.query(InterviewQuestion)
            .filter(InterviewQuestion.interview_id == existing_active.id)
            .count()
        )
        if existing_q_count > 0:
            existing_active.camera_opt_in = camera_opt_in
            db.commit()
            timing = existing_timing or compute_interview_timing(existing_active, now=now_utc)
            return InterviewStartResponse(
                interview_id=existing_active.id,
                session_id=session_id,
                mode="ai",
                camera_opt_in=existing_active.camera_opt_in,
                status=existing_active.status,
                questions_count=existing_q_count,
                started_at=timing["started_at"],
                time_budget_seconds=timing["time_budget_seconds"],
                remaining_time_seconds=timing["remaining_time_seconds"],
                message="Resuming active interview session.",
            )

    resume_json = (
        {"resume_text": profile.resume_text}
        if profile.resume_text and profile.resume_text.strip()
        else None
    )
    try:
        generated = generate_questions(
            resume_json=resume_json,
            job_description=profile.job_description,
            role=profile.target_role,
        )
        if not generated:
            raise ValueError("Question generator returned no questions")
        questions = [
            InterviewQuestion(
                **QuestionItemSchema.model_validate({"order_index": index, **question}).model_dump(mode="json")
            )
            for index, question in enumerate(generated)
        ]
    except Exception:
        logger.exception("Question generation failed for candidate session %s", session_id)
        return api_error(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            message="Interview questions could not be generated. Please try again.",
            code="QUESTION_GENERATION_FAILED",
        )

    interview = existing_active
    if interview is None:
        interview = InterviewSession(
            session_id=session_id,
            mode="ai",
            status="in_progress",
            started_at=datetime.utcnow(),
        )
        db.add(interview)

    interview.camera_opt_in = camera_opt_in
    interview.questions.extend(questions)
    db.commit()
    timing = compute_interview_timing(interview)

    return InterviewStartResponse(
        interview_id=interview.id,
        session_id=session_id,
        mode="ai",
        camera_opt_in=interview.camera_opt_in,
        status=interview.status,
        questions_count=len(questions),
        started_at=timing["started_at"],
        time_budget_seconds=timing["time_budget_seconds"],
        remaining_time_seconds=timing["remaining_time_seconds"],
        message="Interview session started and questions generated successfully.",
    )


# ============================================================================
# MODULE 3 ENDPOINT A2: GET AUTHORITATIVE INTERVIEW TIMING
# GET /api/v1/interview/ai/{interview_id}/timing
# ============================================================================

@router.get(
    "/ai/{interview_id}/timing",
    response_model=InterviewTimingResponse,
    responses={404: {"model": APIErrorResponse}},
)
def get_interview_timing(
    interview_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Returns authoritative server-computed remaining time based on InterviewSession.started_at.
    """
    interview = _get_owned_interview(interview_id, user, db)
    if not interview or interview.mode != "ai":
        return api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Interview with ID {interview_id} not found.",
            code="INTERVIEW_NOT_FOUND",
        )

    timing = compute_interview_timing(interview)
    finished = interview.status == "finished"
    return InterviewTimingResponse(
        interview_id=interview.id,
        status=interview.status,
        started_at=timing["started_at"],
        time_budget_seconds=timing["time_budget_seconds"],
        elapsed_seconds=timing["elapsed_seconds"],
        remaining_time_seconds=0.0 if finished else timing["remaining_time_seconds"],
        is_expired=finished or timing["is_expired"],
    )


# ============================================================================
# MODULE 3 ENDPOINT B: GET GENERATED QUESTIONS
# GET /api/v1/interview/ai/{interview_id}/questions
# ============================================================================

@router.get(
    "/ai/{interview_id}/questions",
    response_model=List[QuestionResponse],
    responses={404: {"model": APIErrorResponse}, 409: {"model": APIErrorResponse}},
)
def get_interview_questions(
    interview_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Validates interview ownership and returns questions in agreed schema and order.
    """
    interview = _get_owned_interview(interview_id, user, db)
    if not interview or interview.mode != "ai":
        return api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Interview with ID {interview_id} not found.",
            code="INTERVIEW_NOT_FOUND",
        )

    if interview.status == "finished":
        return _finished_interview_error()

    questions = (
        db.query(InterviewQuestion)
        .filter(InterviewQuestion.interview_id == interview_id)
        .order_by(InterviewQuestion.order_index.asc(), InterviewQuestion.id.asc())
        .all()
    )

    return [QuestionResponse.model_validate(q) for q in questions]


# ============================================================================
# MODULE 3 ENDPOINT C: FINISH AN INTERVIEW
# POST /api/v1/interview/ai/{interview_id}/finish
# ============================================================================

@router.post(
    "/ai/{interview_id}/finish",
    response_model=InterviewFinishResponse,
    responses={404: {"model": APIErrorResponse}},
)
async def finish_ai_interview(
    interview_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Closes interview after waiting for any in-flight background evaluators,
    preserves follow-up hierarchy, calls report agent, and saves final report. Idempotent.
    """
    interview = _get_owned_interview(interview_id, user, db)
    if not interview:
        return api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Interview with ID {interview_id} not found.",
            code="INTERVIEW_NOT_FOUND",
        )

    async with interview_finish_lock(interview_id):
        await wait_for_interview_evaluations(interview_id)
        db.expire_all()

        interview = db.get(InterviewSession, interview_id) or interview
        existing_report = (
            db.query(InterviewReport)
            .filter(InterviewReport.interview_id == interview_id)
            .first()
        )

        if existing_report and existing_report.status == "finished":
            if interview.status != "finished" or interview.ended_at is None:
                interview.status = "finished"
                interview.ended_at = interview.ended_at or datetime.utcnow()
                db.commit()
            return InterviewFinishResponse(
                interview_id=interview.id,
                session_id=interview.session_id,
                status="finished",
                report_id=existing_report.id,
                overall_score=existing_report.overall_score,
                message="Interview already finished. Retrieved existing report.",
            )

        interview.status = "finished"
        interview.ended_at = interview.ended_at or datetime.utcnow()

        questions = (
            db.query(InterviewQuestion)
            .filter(InterviewQuestion.interview_id == interview_id)
            .order_by(InterviewQuestion.order_index.asc())
            .all()
        )

        answers = (
            db.query(InterviewAnswer)
            .filter(InterviewAnswer.interview_id == interview_id)
            .order_by(InterviewAnswer.id)
            .all()
        )

        answers_by_question: Dict[int, List[InterviewAnswer]] = {}
        for ans in answers:
            answers_by_question.setdefault(ans.question_id, []).append(ans)

        per_question_results = []
        all_speech_scores = []
        all_visual_scores = []

        for q in questions:
            q_answers = answers_by_question.get(q.id, [])
            main_answer = next((a for a in reversed(q_answers) if not a.is_follow_up), None)
            follow_ups = [
                a for a in q_answers if a.is_follow_up and main_answer
                and a.parent_answer_id in (None, main_answer.id)
            ]

            c_score = main_answer.content_score if main_answer else None
            c_reasoning = main_answer.content_reasoning if main_answer else None
            comm_score = main_answer.comm_score if main_answer else None
            comm_notes = main_answer.comm_notes if main_answer else None
            speech_json = main_answer.speech_json if main_answer else None
            visual_json = main_answer.visual_json if (main_answer and interview.camera_opt_in) else None

            if speech_json and "score" in speech_json:
                all_speech_scores.append(speech_json["score"])
            if visual_json and "score" in visual_json and interview.camera_opt_in:
                all_visual_scores.append(visual_json["score"])

            follow_up_list = []
            for fu in follow_ups:
                if fu.speech_json and "score" in fu.speech_json:
                    all_speech_scores.append(fu.speech_json["score"])
                if fu.visual_json and "score" in fu.visual_json and interview.camera_opt_in:
                    all_visual_scores.append(fu.visual_json["score"])

                follow_up_list.append({
                    "answer_id": fu.id,
                    "probe_type": fu.probe_type,
                    "transcript": fu.transcript,
                    "content_score": fu.content_score,
                    "content_reasoning": fu.content_reasoning,
                    "comm_score": fu.comm_score,
                    "comm_notes": fu.comm_notes,
                    "speech_metrics": fu.speech_json,
                    "visual_metrics": fu.visual_json if interview.camera_opt_in else None,
                })

            per_question_results.append({
                "question_id": q.id,
                "question_text": q.question_text,
                "order_index": q.order_index,
                "type": q.type,
                "answer": main_answer.transcript if main_answer else None,
                "content_score": c_score,
                "content_reasoning": c_reasoning,
                "comm_score": comm_score,
                "comm_notes": comm_notes,
                "speech_metrics": speech_json,
                "visual_metrics": visual_json,
                "follow_ups": follow_up_list,
            })

        report_data = await asyncio.to_thread(generate_report, per_question_results)

        avg_speech = (
            round(sum(all_speech_scores) / len(all_speech_scores), 1)
            if all_speech_scores else None
        )
        avg_visual = (
            round(sum(all_visual_scores) / len(all_visual_scores), 1)
            if (all_visual_scores and interview.camera_opt_in) else None
        )

        if not existing_report:
            existing_report = InterviewReport(
                session_id=interview.session_id,
                interview_id=interview.id,
                mode="ai",
            )
            db.add(existing_report)

        existing_report.interview_id = interview.id
        existing_report.mode = "ai"
        existing_report.status = "finished"
        existing_report.overall_score = report_data.get("overall_score")
        existing_report.strengths = report_data.get("strengths", [])
        existing_report.weaknesses = report_data.get("weaknesses", [])
        existing_report.advice = report_data.get("advice", "")
        existing_report.speech_score = avg_speech
        existing_report.visual_score = avg_visual
        existing_report.per_question = per_question_results
        existing_report.completed_at = datetime.utcnow()

        # Compatibility fields for legacy dashboard
        score = existing_report.overall_score
        existing_report.total_score = None if score is None else round(score * 10.0, 1)
        existing_report.feedback = existing_report.advice
        existing_report.suggestions = existing_report.strengths + existing_report.weaknesses

        db.commit()
        db.refresh(existing_report)

        return InterviewFinishResponse(
            interview_id=interview.id,
            session_id=interview.session_id,
            status="finished",
            report_id=existing_report.id,
            overall_score=existing_report.overall_score,
            message="Interview finished and final report generated successfully.",
        )


# ============================================================================
# MODULE 3 ENDPOINT D: FETCH THE INTERVIEW REPORT (Legacy + Module 3)
# GET /api/v1/interview/report/{session_id}
# ============================================================================

@router.get(
    "/report/{session_id}",
    response_model=InterviewAssessmentResponse,
    responses={404: {"model": APIErrorResponse}},
)
def get_interview_report(
    session_id: int,
    interview_id: Optional[int] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Fetches the interview report for an owned candidate session.
    Supports both legacy and Module 3 reports, plus pending state.
    """
    session = _get_owned_candidate_session(session_id, user, db)
    if not session:
        return api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Session with ID {session_id} not found.",
            code="SESSION_NOT_FOUND",
        )

    active_interview, report = select_attempt(db, session_id, interview_id)
    started = active_interview.started_at if active_interview else None
    ended = active_interview.ended_at if active_interview else None
    header = dict(
        candidate_name=user.full_name,
        target_role=session.profile.target_role if session.profile else None,
        started_at=started,
        duration_seconds=int((ended - started).total_seconds())
        if started and ended and ended >= started else None,
    )
    if report:
        return InterviewAssessmentResponse(**report_response(report).model_dump(), **header)

    if active_interview:
        return InterviewAssessmentResponse(
            **header,
            id=0,
            session_id=session_id,
            interview_id=active_interview.id,
            mode=active_interview.mode,
            status=active_interview.status,
            overall_score=None,
            strengths=[],
            weaknesses=[],
            advice=None,
            speech_score=None,
            visual_score=None,
            per_question=[],
            completed_at=None,
            content_score=None,
            communication_score=None,
            delivery_score=None,
            total_score=None,
            feedback="Evaluation in progress.",
            suggestions=[],
        )

    return api_error(
        status_code=status.HTTP_404_NOT_FOUND,
        message=f"Interview report not found for session ID {session_id}.",
        code="REPORT_NOT_FOUND",
    )


# ============================================================================
# MODULE 3 SHARED ROUTES: TRANSCRIBE & TURN ANSWER STUBS
# ============================================================================

@router.post(
    "/ai/{interview_id}/transcribe",
    response_model=TranscribeResponse,
    responses={404: {"model": APIErrorResponse}},
)
async def transcribe_audio(
    interview_id: int,
    audio: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Transcribe WebM audio and remove the temporary file after processing."""
    interview = _get_owned_interview(interview_id, user, db)
    if not interview:
        return api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Interview {interview_id} not found.",
            code="INTERVIEW_NOT_FOUND",
        )

    content_type = (audio.content_type or "").lower().split(";")[0].strip()
    filename = (audio.filename or "").lower().strip()
    allowed_types = {"audio/webm", "video/webm"}
    is_webm_filename = filename.endswith(".webm")
    if content_type not in allowed_types and not (
        is_webm_filename and content_type in {"", "application/octet-stream"}
    ):
        return api_error(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            message="Only WebM audio is supported.",
            code="UNSUPPORTED_AUDIO_FORMAT",
        )

    max_size = 10 * 1024 * 1024

    try:
        content = await audio.read(max_size + 1)
        if not content:
            return api_error(
                status_code=status.HTTP_400_BAD_REQUEST,
                message="Audio file is empty.",
                code="EMPTY_AUDIO",
            )
        if len(content) > max_size:
            return api_error(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                message="Audio file exceeds the 10 MB limit.",
                code="AUDIO_TOO_LARGE",
            )

        with _temporary_audio(content) as temp_path:
            result = await run_in_threadpool(transcribe_audio_file, temp_path)
        return TranscribeResponse(**result)

    except STTError as exc:
        error_status = (
            status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
            if exc.code == "AUDIO_TOO_LARGE"
            else status.HTTP_400_BAD_REQUEST
            if exc.code == "EMPTY_AUDIO"
            else status.HTTP_415_UNSUPPORTED_MEDIA_TYPE
            if exc.code == "UNSUPPORTED_AUDIO_FORMAT"
            else status.HTTP_422_UNPROCESSABLE_ENTITY
        )
        return api_error(
            status_code=error_status,
            message=exc.message,
            code=exc.code,
        )
    except Exception:
        return api_error(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            message="Audio transcription failed.",
            code="TRANSCRIPTION_FAILED",
        )
    finally:
        await audio.close()


@router.post(
    "/ai/{interview_id}/answer",
    response_model=AnswerSubmitResponse,
    responses={
        404: {"model": APIErrorResponse},
        400: {"model": APIErrorResponse},
        409: {"model": APIErrorResponse},
        413: {"model": APIErrorResponse},
        415: {"model": APIErrorResponse},
        422: {"model": APIErrorResponse},
    },
)
async def submit_turn_answer(
    interview_id: int,
    background_tasks: BackgroundTasks,
    question_id: int = Form(...),
    answer_text: Optional[str] = Form(None),
    is_follow_up: bool = Form(False),
    probe_type: Optional[str] = Form(None),
    landmarks: Optional[str] = Form(None),
    audio: Optional[UploadFile] = File(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Validate interview ownership and delegate turn processing to the Interview Orchestrator.
    """
    interview = _get_owned_interview(interview_id, user, db)
    if not interview or interview.mode != "ai":
        return api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Interview {interview_id} not found.",
            code="INTERVIEW_NOT_FOUND",
        )

    if interview.status == "finished":
        return _finished_interview_error()

    try:
        return await process_interview_answer(
            interview=interview,
            question_id=question_id,
            answer_text=answer_text,
            landmarks=landmarks,
            audio=audio,
            db=db,
            background_tasks=background_tasks,
            is_follow_up=is_follow_up,
            probe_type=probe_type,
            transcribe_fn=transcribe,
            decide_next_fn=decide_next,
            evaluate_content_fn=evaluate_content,
            evaluate_communication_fn=evaluate_communication,
            evaluate_speech_fn=evaluate_speech,
            evaluate_visual_fn=evaluate_visual,
        )
    except OrchestratorError as exc:
        return api_error(
            status_code=exc.status_code,
            message=exc.message,
            code=exc.code,
        )

# ============================================================================
# LEGACY & HUMAN INTERVIEW ROUTES (Preserved for compatibility)
# ============================================================================

@router.post("/submit/{session_id}", response_model=InterviewReportResponse)
def submit_interview_evaluation(
    session_id: int,
    report_in: InterviewReportCreate,
    _owned: CandidateSession = Depends(get_owned_session),
    db: Session = Depends(get_db),
):
    total = round((report_in.content_score + report_in.communication_score + report_in.delivery_score) / 3.0, 2)
    overall_10 = min(10.0, max(0.0, round(total / 10.0, 1)))

    interview_record = InterviewReport(
        session_id=session_id,
        mode=report_in.mode,
        content_score=report_in.content_score,
        communication_score=report_in.communication_score,
        delivery_score=report_in.delivery_score,
        total_score=total,
        overall_score=overall_10,
        status="finished",
        feedback=report_in.feedback or "Strong domain knowledge; maintain clear speech pacing.",
        suggestions=report_in.suggestions or ["Elaborate on technical project architecture.", "Structure answers using STAR method."],
        strengths=report_in.suggestions or ["Structured answers"],
        weaknesses=[],
        advice=report_in.feedback or "Practice speaking pace.",
    )
    db.add(interview_record)
    db.commit()
    db.refresh(interview_record)

    return InterviewReportResponse.model_validate(interview_record)


@router.get("/slots", response_model=List[dict])
def get_open_slots(db: Session = Depends(get_db)):
    slots = db.query(InterviewerAvailability).filter(InterviewerAvailability.is_booked == False).all()
    if not slots:
        default_slots = [
            InterviewerAvailability(
                interviewer_name="Senior Tech Lead",
                slot_time="Tomorrow at 2:00 PM",
                meeting_link="https://meet.jit.si/prep-pilot-slot1",
            ),
            InterviewerAvailability(
                interviewer_name="Principal Engineer",
                slot_time="Tomorrow at 4:00 PM",
                meeting_link="https://meet.jit.si/prep-pilot-slot2",
            ),
        ]
        db.add_all(default_slots)
        db.commit()
        slots = db.query(InterviewerAvailability).filter(InterviewerAvailability.is_booked == False).all()

    return [
        {
            "id": s.id,
            "interviewer_name": s.interviewer_name,
            "slot_time": s.slot_time,
            "meeting_link": s.meeting_link,
        }
        for s in slots
    ]
