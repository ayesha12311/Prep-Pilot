from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status, Body
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from typing import List, Optional, Dict, Any
from datetime import datetime
import json
import os
import tempfile

from app.core.database import get_db
from app.models.session import Session as CandidateSession
from app.models.profile import CandidateProfile
from app.models.interview import InterviewSession, InterviewQuestion, InterviewAnswer
from app.models.interview_report import InterviewReport
from app.models.interviewer_availability import InterviewerAvailability

from app.schemas.interview import (
    InterviewStartRequest,
    InterviewStartResponse,
    QuestionResponse,
    TranscribeResponse,
    AnswerSubmitResponse,
    InterviewFinishResponse,
    InterviewReportResponse,
    InterviewReportCreate,
    SlotBookingRequest,
    APIErrorResponse
)

from app.agents.stubs import (
    generate_questions,
    decide_next,
    transcribe,
    evaluate_content,
    evaluate_communication,
    evaluate_speech,
    evaluate_visual,
    generate_report
)

router = APIRouter(prefix="/interview", tags=["Interview Module"])


# ============================================================================
# HELPER FOR CONSISTENT API ERROR FORMAT
# ============================================================================

def api_error(status_code: int, message: str, code: str):
    return JSONResponse(
        status_code=status_code,
        content={"error": message, "code": code}
    )


# ============================================================================
# PERSON 5 ENDPOINT A: START AN AI INTERVIEW
# POST /api/v1/interview/ai/start/{session_id}
# ============================================================================

@router.post(
    "/ai/start/{session_id}",
    response_model=InterviewStartResponse,
    responses={
        404: {"model": APIErrorResponse},
        400: {"model": APIErrorResponse}
    }
)
def start_ai_interview(
    session_id: int,
    request: Optional[InterviewStartRequest] = None,
    db: Session = Depends(get_db)
):
    """
    Validates actual session, creates an interview session, persists generated
    questions from Person 2's generator, and returns the real interview_id.
    """
    # 1. Validate that the candidate session exists
    session = db.query(CandidateSession).filter(CandidateSession.id == session_id).first()
    if not session:
        return api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Session with ID {session_id} not found.",
            code="SESSION_NOT_FOUND"
        )

    camera_opt_in = request.camera_opt_in if request else False

    # 2. Check for existing active interview session for this session_id
    existing_active = (
        db.query(InterviewSession)
        .filter(
            InterviewSession.session_id == session_id,
            InterviewSession.status == "in_progress"
        )
        .first()
    )

    if existing_active:
        # Check if it already has questions
        existing_q_count = (
            db.query(InterviewQuestion)
            .filter(InterviewQuestion.interview_id == existing_active.id)
            .count()
        )
        if existing_q_count > 0:
            existing_active.camera_opt_in = camera_opt_in
            db.commit()
            return InterviewStartResponse(
                interview_id=existing_active.id,
                session_id=session_id,
                mode="ai",
                camera_opt_in=existing_active.camera_opt_in,
                status=existing_active.status,
                questions_count=existing_q_count,
                message="Resuming active interview session."
            )

    # 3. Create new interview session
    interview = InterviewSession(
        session_id=session_id,
        mode="ai",
        camera_opt_in=camera_opt_in,
        status="in_progress",
        started_at=datetime.utcnow()
    )
    db.add(interview)
    db.commit()
    db.refresh(interview)

    # 4. Fetch candidate profile for JD and Resume grounding
    profile = db.query(CandidateProfile).filter(CandidateProfile.session_id == session_id).first()
    resume_json = {"resume_text": profile.resume_text} if (profile and profile.resume_text) else None
    job_description = profile.job_description if profile else "Software Engineer"
    role = profile.target_role if profile else "Software Engineer"

    # 5. Call Person 2's question generator contract
    generated = generate_questions(
        resume_json=resume_json,
        job_description=job_description,
        role=role
    )

    # 6. Persist questions in database
    for q in generated:
        question_record = InterviewQuestion(
            interview_id=interview.id,
            question_text=q["question_text"],
            based_on=q.get("based_on", "job_description"),
            type=q.get("type", "technical"),
            intent=q.get("intent", ""),
            expected_points=q.get("expected_points", []),
            order_index=q.get("order_index", 0)
        )
        db.add(question_record)

    db.commit()

    return InterviewStartResponse(
        interview_id=interview.id,
        session_id=session_id,
        mode="ai",
        camera_opt_in=interview.camera_opt_in,
        status=interview.status,
        questions_count=len(generated),
        message="Interview session started and questions generated successfully."
    )


# ============================================================================
# PERSON 5 ENDPOINT B: GET GENERATED QUESTIONS
# GET /api/v1/interview/ai/{interview_id}/questions
# ============================================================================

@router.get(
    "/ai/{interview_id}/questions",
    response_model=List[QuestionResponse],
    responses={404: {"model": APIErrorResponse}}
)
def get_interview_questions(
    interview_id: int,
    db: Session = Depends(get_db)
):
    """
    Validates interview existence and returns questions in agreed schema and order.
    """
    interview = db.query(InterviewSession).filter(InterviewSession.id == interview_id).first()
    if not interview:
        return api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Interview with ID {interview_id} not found.",
            code="INTERVIEW_NOT_FOUND"
        )

    questions = (
        db.query(InterviewQuestion)
        .filter(InterviewQuestion.interview_id == interview_id)
        .order_by(InterviewQuestion.order_index.asc())
        .all()
    )

    return [QuestionResponse.model_validate(q) for q in questions]


# ============================================================================
# PERSON 5 ENDPOINT C: FINISH AN INTERVIEW
# POST /api/v1/interview/ai/{interview_id}/finish
# ============================================================================

@router.post(
    "/ai/{interview_id}/finish",
    response_model=InterviewFinishResponse,
    responses={404: {"model": APIErrorResponse}}
)
def finish_ai_interview(
    interview_id: int,
    db: Session = Depends(get_db)
):
    """
    Closes interview, retrieves answers/evaluator results, preserves follow-up
    hierarchy, calls Person 1's report agent, and saves final report.
    Idempotent and supports safe retries.
    """
    interview = db.query(InterviewSession).filter(InterviewSession.id == interview_id).first()
    if not interview:
        return api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Interview with ID {interview_id} not found.",
            code="INTERVIEW_NOT_FOUND"
        )

    # 1. Check if report already exists (idempotent retry)
    existing_report = (
        db.query(InterviewReport)
        .filter(
            (InterviewReport.interview_id == interview_id) |
            ((InterviewReport.session_id == interview.session_id) & (InterviewReport.mode == "ai"))
        )
        .order_by(InterviewReport.completed_at.desc())
        .first()
    )

    if existing_report and existing_report.status == "finished":
        interview.status = "finished"
        interview.ended_at = interview.ended_at or datetime.utcnow()
        db.commit()
        return InterviewFinishResponse(
            interview_id=interview.id,
            session_id=interview.session_id,
            status="finished",
            report_id=existing_report.id,
            overall_score=existing_report.overall_score,
            message="Interview already finished. Retrieved existing report."
        )

    # 2. Mark interview finished
    interview.status = "finished"
    interview.ended_at = datetime.utcnow()

    # 3. Fetch questions and answers
    questions = (
        db.query(InterviewQuestion)
        .filter(InterviewQuestion.interview_id == interview_id)
        .order_by(InterviewQuestion.order_index.asc())
        .all()
    )

    answers = (
        db.query(InterviewAnswer)
        .filter(InterviewAnswer.interview_id == interview_id)
        .all()
    )

    # Map answers by question_id
    answers_by_question: Dict[int, List[InterviewAnswer]] = {}
    for ans in answers:
        answers_by_question.setdefault(ans.question_id, []).append(ans)

    # Build per_question breakdown preserving follow-ups
    per_question_results = []
    all_speech_scores = []
    all_visual_scores = []

    for q in questions:
        q_answers = answers_by_question.get(q.id, [])
        main_answer = next((a for a in q_answers if not a.is_follow_up), None)
        follow_ups = [a for a in q_answers if a.is_follow_up]

        # Extract main answer scores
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
                "visual_metrics": fu.visual_json if interview.camera_opt_in else None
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
            "follow_ups": follow_up_list
        })

    # 4. Synthesize report via Person 1's report agent contract
    report_data = generate_report(per_question_results)

    avg_speech = (
        round(sum(all_speech_scores) / len(all_speech_scores), 1)
        if all_speech_scores else None
    )
    avg_visual = (
        round(sum(all_visual_scores) / len(all_visual_scores), 1)
        if (all_visual_scores and interview.camera_opt_in) else None
    )

    # 5. Persist report
    if not existing_report:
        existing_report = InterviewReport(
            session_id=interview.session_id,
            interview_id=interview.id,
            mode="ai"
        )
        db.add(existing_report)

    existing_report.interview_id = interview.id
    existing_report.mode = "ai"
    existing_report.status = "finished"
    existing_report.overall_score = report_data.get("overall_score", 8.0)
    existing_report.strengths = report_data.get("strengths", [])
    existing_report.weaknesses = report_data.get("weaknesses", [])
    existing_report.advice = report_data.get("advice", "")
    existing_report.speech_score = avg_speech
    existing_report.visual_score = avg_visual
    existing_report.per_question = per_question_results
    existing_report.completed_at = datetime.utcnow()

    # Compatibility fields for legacy tests / dashboard
    existing_report.total_score = round((existing_report.overall_score or 8.0) * 10.0, 1)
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
        message="Interview finished and final report generated successfully."
    )


# ============================================================================
# PERSON 5 ENDPOINT D: FETCH THE INTERVIEW REPORT
# GET /api/v1/interview/report/{session_id}
# ============================================================================

@router.get(
    "/report/{session_id}",
    response_model=InterviewReportResponse,
    responses={404: {"model": APIErrorResponse}}
)
def get_interview_report(
    session_id: int,
    db: Session = Depends(get_db)
):
    """
    Fetches the interview report for the given candidate session.
    Returns 0.0-10.0 scores, null for genuinely unavailable dimensions,
    and reports status ('pending' or 'finished').
    """
    # Look for finished report first
    report = (
        db.query(InterviewReport)
        .filter(InterviewReport.session_id == session_id)
        .order_by(InterviewReport.completed_at.desc())
        .first()
    )

    if report:
        # Sync overall_score if legacy total_score exists
        if report.overall_score is None and report.total_score is not None:
            report.overall_score = round(report.total_score / 10.0, 1)

        return InterviewReportResponse.model_validate(report)

    # Check if an interview session exists in progress / pending
    active_interview = (
        db.query(InterviewSession)
        .filter(InterviewSession.session_id == session_id)
        .order_by(InterviewSession.started_at.desc())
        .first()
    )

    if active_interview:
        # Return pending report state
        return InterviewReportResponse(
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
            suggestions=[]
        )

    return api_error(
        status_code=status.HTTP_404_NOT_FOUND,
        message=f"Interview report not found for session ID {session_id}.",
        code="REPORT_NOT_FOUND"
    )


# ============================================================================
# SHARED ROUTES: PERSON 3 (TRANSCRIBE) & PERSON 2 (ANSWER) STUBS
# ============================================================================

@router.post(
    "/ai/{interview_id}/transcribe",
    response_model=TranscribeResponse,
    responses={404: {"model": APIErrorResponse}}
)
async def transcribe_audio(
    interview_id: int,
    audio: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """
    Person 3's STT Route. Transcribes incoming audio and immediately cleans up temp files.
    """
    interview = db.query(InterviewSession).filter(InterviewSession.id == interview_id).first()
    if not interview:
        return api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Interview {interview_id} not found.",
            code="INTERVIEW_NOT_FOUND"
        )

    # Save audio temporarily
    temp_dir = tempfile.gettempdir()
    temp_path = os.path.join(temp_dir, f"prep_pilot_turn_{interview_id}_{int(datetime.utcnow().timestamp())}.webm")
    try:
        content = await audio.read()
        with open(temp_path, "wb") as f:
            f.write(content)

        # Call transcribe
        result = transcribe(temp_path)
    finally:
        # Mandatory privacy checklist: delete audio file immediately after processing
        if os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except Exception:
                pass

    return TranscribeResponse(**result)


@router.post(
    "/ai/{interview_id}/answer",
    response_model=AnswerSubmitResponse,
    responses={404: {"model": APIErrorResponse}}
)
async def submit_turn_answer(
    interview_id: int,
    question_id: int = Form(...),
    answer_text: Optional[str] = Form(None),
    landmarks: Optional[str] = Form(None),
    audio: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db)
):
    """
    Person 2's turn answer orchestrator stub.
    Processes candidate answer, persists record, and returns AI dialogue decision.
    """
    interview = db.query(InterviewSession).filter(InterviewSession.id == interview_id).first()
    if not interview:
        return api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Interview {interview_id} not found.",
            code="INTERVIEW_NOT_FOUND"
        )

    question = db.query(InterviewQuestion).filter(InterviewQuestion.id == question_id).first()
    if not question:
        return api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Question {question_id} not found.",
            code="QUESTION_NOT_FOUND"
        )

    # Transcribe audio if provided
    final_text = answer_text or ""
    if audio and not final_text:
        temp_dir = tempfile.gettempdir()
        temp_path = os.path.join(temp_dir, f"turn_{interview_id}_{int(datetime.utcnow().timestamp())}.webm")
        try:
            content = await audio.read()
            with open(temp_path, "wb") as f:
                f.write(content)
            res = transcribe(temp_path)
            final_text = res.get("transcript", "")
        finally:
            if os.path.exists(temp_path):
                try:
                    os.remove(temp_path)
                except Exception:
                    pass

    # Parse numeric landmarks if provided
    landmark_dict = None
    if landmarks and interview.camera_opt_in:
        try:
            landmark_dict = json.loads(landmarks)
            landmark_dict["opted_in"] = True
        except Exception:
            landmark_dict = None

    # Call evaluator stubs
    content_eval = evaluate_content(question.question_text, final_text, question.expected_points or [])
    comm_eval = evaluate_communication(final_text)
    speech_eval = evaluate_speech("", final_text)
    visual_eval = evaluate_visual(landmark_dict) if interview.camera_opt_in else None

    # Persist answer record
    answer_record = InterviewAnswer(
        interview_id=interview_id,
        question_id=question_id,
        is_follow_up=False,
        transcript=final_text,
        content_score=content_eval.get("score"),
        content_reasoning=content_eval.get("reasoning"),
        comm_score=comm_eval.get("score"),
        comm_notes=comm_eval.get("notes"),
        speech_json=speech_eval,
        visual_json=visual_eval
    )
    db.add(answer_record)
    db.commit()
    db.refresh(answer_record)

    # Call dialogue decision agent
    decision = decide_next(
        question={"question_text": question.question_text},
        answer=final_text,
        history=[],
        context={},
        follow_up_depth=0
    )

    return AnswerSubmitResponse(
        transcript=final_text,
        action=decision["action"],
        ack=decision["ack"],
        spoken_text=decision["spoken_text"],
        question_id=question_id,
        probe_type=decision.get("probe_type")
    )


# ============================================================================
# LEGACY & HUMAN INTERVIEW ROUTES (Preserved for compatibility)
# ============================================================================

@router.post("/submit/{session_id}", response_model=InterviewReportResponse)
def submit_interview_evaluation(
    session_id: int,
    report_in: InterviewReportCreate,
    db: Session = Depends(get_db)
):
    total = round((report_in.content_score + report_in.communication_score + report_in.delivery_score) / 3.0, 2)
    overall_10 = round(total / 10.0, 1)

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
        advice=report_in.feedback or "Practice speaking pace."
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
                meeting_link="https://meet.jit.si/prep-pilot-slot1"
            ),
            InterviewerAvailability(
                interviewer_name="Principal Engineer",
                slot_time="Tomorrow at 4:00 PM",
                meeting_link="https://meet.jit.si/prep-pilot-slot2"
            )
        ]
        db.add_all(default_slots)
        db.commit()
        slots = db.query(InterviewerAvailability).filter(InterviewerAvailability.is_booked == False).all()

    return [
        {
            "id": s.id,
            "interviewer_name": s.interviewer_name,
            "slot_time": s.slot_time,
            "meeting_link": s.meeting_link
        }
        for s in slots
    ]
