"""Interview Orchestrator for Module 3 AI Interview turns.

Coordinates:
- Temp audio validation/storage and STT transcription (Person 3)
- Persisted interview history, follow-up depth, and 30-minute/turn budgets
- Non-blocking Dialogue Agent decisions (Person 2)
- Background parallel evaluator execution via asyncio.gather with per-evaluator
  timeouts and deferred audio cleanup after prosody extraction finishes
"""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
import inspect
import json
import logging
import os
import tempfile
import threading
import time
from datetime import datetime
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

from fastapi import BackgroundTasks, UploadFile, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from app.agents import (
    evaluate_communication as default_evaluate_communication,
    evaluate_content as default_evaluate_content,
    evaluate_speech as default_evaluate_speech,
    evaluate_visual as default_evaluate_visual,
)
from app.agents.contracts import DialogueActionEnum, ProbeTypeEnum
from app.agents.dialogue_agent import decide_next as default_decide_next
from app.core.config import settings
from app.models.interview import InterviewAnswer, InterviewQuestion, InterviewSession
from app.models.profile import CandidateProfile
from app.schemas.interview import AnswerSubmitResponse
from app.services.stt_service import STTError, transcribe as default_transcribe

logger = logging.getLogger(__name__)

MAX_AUDIO_SIZE = 10 * 1024 * 1024  # 10 MB, matching /transcribe
ALLOWED_AUDIO_TYPES = {"audio/webm", "video/webm"}

_sync_lock = threading.Lock()


class _PendingEvaluation:
    """Thread- and loop-safe completion handle for one scheduled evaluation turn."""

    def __init__(self, interview_id: int) -> None:
        self.interview_id = interview_id
        self.created_at = time.monotonic()
        self.done_event = threading.Event()
        self._removed = False
        try:
            self.loop: Optional[asyncio.AbstractEventLoop] = asyncio.get_running_loop()
            self.async_event: Optional[asyncio.Event] = asyncio.Event()
        except RuntimeError:
            self.loop = None
            self.async_event = None

    def mark_done(self) -> None:
        with _sync_lock:
            self.done_event.set()
            if not self._removed:
                self._removed = True
                pending = _pending_evaluations.get(self.interview_id)
                if pending is not None:
                    pending.discard(self)
                    if not pending:
                        _pending_evaluations.pop(self.interview_id, None)
        if self.loop is not None and self.async_event is not None:
            try:
                self.loop.call_soon_threadsafe(self.async_event.set)
            except RuntimeError:
                pass

    async def wait(self, timeout: float) -> bool:
        if self.done_event.is_set():
            return True
        if timeout <= 0:
            return self.done_event.is_set()
        current_loop = asyncio.get_running_loop()
        if self.async_event is not None and self.loop is current_loop:
            try:
                await asyncio.wait_for(self.async_event.wait(), timeout=timeout)
                return True
            except asyncio.TimeoutError:
                return self.done_event.is_set()
        return await asyncio.to_thread(self.done_event.wait, timeout)


class _FinishLockEntry:
    """Ref-counted per-(loop, interview) lock to serialize concurrent /finish calls."""

    def __init__(self) -> None:
        self.lock = asyncio.Lock()
        self.waiters = 0


_pending_evaluations: Dict[int, Set[_PendingEvaluation]] = {}
_finish_locks: Dict[Tuple[int, int], _FinishLockEntry] = {}


def _stale_evaluation_ttl_seconds() -> float:
    return max(60.0, float(settings.INTERVIEW_EVALUATOR_TIMEOUT_SECONDS) * 3.0)


def _purge_stale_evaluations_locked(now: float) -> None:
    ttl = _stale_evaluation_ttl_seconds()
    for interview_id in list(_pending_evaluations.keys()):
        entries = _pending_evaluations[interview_id]
        stale = [entry for entry in entries if (now - entry.created_at) >= ttl]
        for entry in stale:
            entry._removed = True
            entries.discard(entry)
        if not entries:
            _pending_evaluations.pop(interview_id, None)


def register_pending_evaluation(interview_id: int) -> _PendingEvaluation:
    """Register an in-flight background evaluation handle before scheduling it."""
    entry = _PendingEvaluation(interview_id)
    with _sync_lock:
        _purge_stale_evaluations_locked(entry.created_at)
        _pending_evaluations.setdefault(interview_id, set()).add(entry)
    return entry


def pending_evaluation_count(interview_id: Optional[int] = None) -> int:
    """Return active pending evaluation count (for an interview or globally)."""
    with _sync_lock:
        _purge_stale_evaluations_locked(time.monotonic())
        if interview_id is not None:
            return len(_pending_evaluations.get(interview_id, ()))
        return sum(len(entries) for entries in _pending_evaluations.values())


def clear_pending_evaluations(interview_id: Optional[int] = None) -> None:
    """Remove pending evaluation handles (useful when tests construct unexecuted BackgroundTasks)."""
    with _sync_lock:
        if interview_id is not None:
            entries = _pending_evaluations.pop(interview_id, set())
            for entry in entries:
                entry._removed = True
        else:
            for entries in _pending_evaluations.values():
                for entry in entries:
                    entry._removed = True
            _pending_evaluations.clear()


async def wait_for_interview_evaluations(
    interview_id: int,
    timeout_seconds: Optional[float] = None,
) -> bool:
    """Wait until all in-flight background evaluations for an interview commit or time out."""
    max_wait = (
        float(timeout_seconds)
        if timeout_seconds is not None
        else float(settings.INTERVIEW_EVALUATOR_TIMEOUT_SECONDS) + 2.0
    )
    deadline = time.monotonic() + max(0.0, max_wait)

    while True:
        now = time.monotonic()
        with _sync_lock:
            _purge_stale_evaluations_locked(now)
            batch = list(_pending_evaluations.get(interview_id, ()))
        if not batch:
            return True

        remaining = deadline - now
        if remaining <= 0:
            logger.warning(
                "Timed out waiting %.2fs for %d pending background evaluation(s) on interview %s.",
                max_wait,
                len(batch),
                interview_id,
            )
            return False

        await asyncio.gather(*(entry.wait(remaining) for entry in batch), return_exceptions=True)


@asynccontextmanager
async def interview_finish_lock(interview_id: int):
    """Serialize report generation per interview within the active event loop."""
    loop_key = (id(asyncio.get_running_loop()), interview_id)
    with _sync_lock:
        entry = _finish_locks.get(loop_key)
        if entry is None:
            entry = _FinishLockEntry()
            _finish_locks[loop_key] = entry
        entry.waiters += 1

    try:
        async with entry.lock:
            yield
    finally:
        with _sync_lock:
            entry.waiters -= 1
            if entry.waiters <= 0:
                _finish_locks.pop(loop_key, None)


class OrchestratorError(Exception):
    """Domain error mapped to consistent APIErrorResponse JSON by the route."""

    def __init__(self, status_code: int, message: str, code: str):
        self.status_code = status_code
        self.message = message
        self.code = code
        super().__init__(message)


def _safe_remove_file(path: Optional[str]) -> None:
    if not path:
        return
    try:
        os.remove(path)
    except FileNotFoundError:
        pass  # Already removed.
    except OSError:
        # Exception details can include the user's local path.
        logger.warning("Could not delete temporary interview audio file.")


async def _save_temp_audio(audio: UploadFile) -> str:
    content_type = (audio.content_type or "").lower().split(";")[0].strip()
    filename = (audio.filename or "").lower().strip()
    is_webm_filename = filename.endswith(".webm")
    if content_type not in ALLOWED_AUDIO_TYPES and not (
        is_webm_filename and content_type in {"", "application/octet-stream"}
    ):
        await audio.close()
        raise OrchestratorError(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            message="Only WebM audio is supported.",
            code="UNSUPPORTED_AUDIO_FORMAT",
        )

    try:
        content = await audio.read(MAX_AUDIO_SIZE + 1)
    finally:
        await audio.close()

    if not content:
        raise OrchestratorError(
            status_code=status.HTTP_400_BAD_REQUEST,
            message="Audio file is empty.",
            code="EMPTY_AUDIO",
        )
    if len(content) > MAX_AUDIO_SIZE:
        raise OrchestratorError(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            message="Audio file exceeds the 10 MB limit.",
            code="AUDIO_TOO_LARGE",
        )

    temp_file = tempfile.NamedTemporaryFile(
        mode="wb", suffix=".webm", prefix="prep_pilot_turn_", delete=False
    )
    temp_path = temp_file.name
    try:
        with temp_file:
            temp_file.write(content)
        return temp_path
    except OSError as exc:
        _safe_remove_file(temp_path)
        raise OrchestratorError(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            message="Audio transcription failed.",
            code="TRANSCRIPTION_FAILED",
        ) from exc


def _parse_landmarks(landmarks_raw: Optional[str], camera_opt_in: bool) -> Optional[Dict[str, Any]]:
    if not landmarks_raw or not camera_opt_in:
        return None
    if len(landmarks_raw.encode("utf-8")) > 131_072:
        return None
    try:
        parsed = json.loads(landmarks_raw)
    except Exception:
        return None
    if not isinstance(parsed, dict):
        return None
    parsed.setdefault("opted_in", True)
    return parsed


def calculate_follow_up_state(
    prior_answers_for_question: List[InterviewAnswer],
    is_follow_up_hint: Optional[bool] = None,
) -> Tuple[bool, Optional[int], int]:
    """Compute (is_follow_up, parent_answer_id, follow_up_depth) for a question.

    Follow-up depth excludes the original main answer:
    - Original main answer: depth 0
    - First follow-up answer: depth 1
    - Second follow-up answer: depth 2
    """
    main_answer = next(
        (ans for ans in reversed(prior_answers_for_question) if not ans.is_follow_up),
        None,
    )
    if is_follow_up_hint is True and main_answer is None:
        raise OrchestratorError(
            status_code=status.HTTP_409_CONFLICT,
            message="Submit the main answer first.",
            code="MISSING_PARENT",
        )
    if main_answer is None:
        return False, None, 0

    prior_followups = sum(1 for ans in prior_answers_for_question if ans.is_follow_up)
    return True, main_answer.id, prior_followups + 1


def build_dialogue_history(
    questions: List[InterviewQuestion],
    answers: List[InterviewAnswer],
) -> List[Dict[str, Any]]:
    """Build chronological turn history from persisted interview questions and answers."""
    q_map = {q.id: q for q in questions}
    history: List[Dict[str, Any]] = []
    for ans in answers:
        q = q_map.get(ans.question_id)
        history.append({
            "answer_id": ans.id,
            "question_id": ans.question_id,
            "question_text": q.question_text if q else "",
            "answer": ans.transcript or "",
            "is_follow_up": bool(ans.is_follow_up),
            "parent_answer_id": ans.parent_answer_id,
            "probe_type": ans.probe_type,
        })
    return history


def compute_interview_timing(
    interview: InterviewSession,
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Compute authoritative server wall-clock timing from InterviewSession.started_at."""
    current_time = now or datetime.utcnow()
    started_at = interview.started_at
    time_budget = int(settings.INTERVIEW_TIME_BUDGET_SECONDS)
    elapsed_seconds = max(0.0, (current_time - started_at).total_seconds()) if started_at else 0.0
    remaining_time_seconds = max(0.0, float(time_budget) - elapsed_seconds)
    return {
        "started_at": started_at,
        "time_budget_seconds": time_budget,
        "elapsed_seconds": round(elapsed_seconds, 2),
        "remaining_time_seconds": round(remaining_time_seconds, 2),
        "is_expired": remaining_time_seconds <= 0.0,
    }


def build_dialogue_context(
    interview: InterviewSession,
    questions: List[InterviewQuestion],
    current_question: InterviewQuestion,
    answers: List[InterviewAnswer],
    profile: Optional[CandidateProfile],
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Build budget and profile context using persisted session timestamps and limits."""
    timing = compute_interview_timing(interview, now=now)
    elapsed_seconds = timing["elapsed_seconds"]
    remaining_time_seconds = timing["remaining_time_seconds"]

    total_questions = len(questions)
    current_question_index = next(
        (idx for idx, q in enumerate(questions) if q.id == current_question.id),
        0,
    )
    remaining_questions = max(0, total_questions - 1 - current_question_index)

    max_turns = int(settings.INTERVIEW_MAX_TOTAL_TURNS)
    total_turns = len(answers) + 1
    remaining_turns = max(0, max_turns - total_turns)

    context: Dict[str, Any] = {
        "current_question_index": current_question_index,
        "total_questions": total_questions,
        "remaining_questions": remaining_questions,
        "is_last_question": remaining_questions == 0,
        "total_turns": total_turns,
        "remaining_turns": remaining_turns,
        "elapsed_seconds": round(elapsed_seconds, 2),
        "remaining_time_seconds": round(remaining_time_seconds, 2),
    }

    if profile:
        if profile.target_role:
            context["role"] = profile.target_role
        if profile.job_description:
            context["job_description"] = profile.job_description
        if profile.resume_text and profile.resume_text.strip():
            context["resume"] = {"resume_text": profile.resume_text}

    return context


def _consume_late_task_exception(task: asyncio.Task, label: str) -> None:
    if task.cancelled():
        return
    exc = task.exception()
    if exc is not None:
        logger.warning("Background evaluator '%s' failed after completion: %s", label, exc)


async def _invoke_callable(fn: Callable[..., Any], *args: Any) -> Any:
    if inspect.iscoroutinefunction(fn):
        return await fn(*args)
    return await asyncio.to_thread(fn, *args)


def _run_speech_and_cleanup(
    speech_fn: Callable[[str, str], Any],
    audio_path: str,
    transcript: str,
) -> Any:
    """Execute speech evaluation and remove temp audio only after worker completion."""
    try:
        return speech_fn(audio_path, transcript)
    finally:
        _safe_remove_file(audio_path)


async def _run_with_timeout(
    fn: Callable[..., Any],
    args: Tuple[Any, ...],
    timeout_sec: float,
    label: str,
) -> Any:
    task = asyncio.create_task(_invoke_callable(fn, *args))
    task.add_done_callback(lambda t: _consume_late_task_exception(t, label))
    try:
        return await asyncio.wait_for(asyncio.shield(task), timeout=timeout_sec)
    except asyncio.TimeoutError:
        logger.warning("Evaluator '%s' timed out after %.2fs; storing None.", label, timeout_sec)
        return None
    except Exception as exc:
        logger.warning("Evaluator '%s' raised error (%s); storing None.", label, exc)
        return None


async def run_background_evaluations(
    answer_id: int,
    question_text: str,
    expected_points: List[str],
    transcript: str,
    temp_audio_path: Optional[str],
    landmark_dict: Optional[Dict[str, Any]],
    camera_opt_in: bool,
    session_factory: sessionmaker,
    *,
    evaluate_content_fn: Callable[[str, str, List[str]], Any] = default_evaluate_content,
    evaluate_communication_fn: Callable[[str], Any] = default_evaluate_communication,
    evaluate_speech_fn: Callable[[str, str], Any] = default_evaluate_speech,
    evaluate_visual_fn: Callable[[Dict[str, Any]], Any] = default_evaluate_visual,
    timeout_seconds: Optional[float] = None,
    pending_eval: Optional[_PendingEvaluation] = None,
) -> None:
    """Run applicable evaluators concurrently with timeouts and persist results."""
    timeout = float(
        timeout_seconds
        if timeout_seconds is not None
        else settings.INTERVIEW_EVALUATOR_TIMEOUT_SECONDS
    )

    try:
        speech_worker_started = False
        try:
            async def _noop() -> None:
                return None

            speech_coro: Any
            if temp_audio_path:
                if inspect.iscoroutinefunction(evaluate_speech_fn):
                    async def _async_speech_and_cleanup() -> Any:
                        try:
                            return await evaluate_speech_fn(temp_audio_path, transcript)
                        finally:
                            _safe_remove_file(temp_audio_path)

                    async def _run_async_speech_with_timeout() -> Any:
                        task = asyncio.create_task(_async_speech_and_cleanup())
                        task.add_done_callback(lambda t: _consume_late_task_exception(t, "speech"))
                        try:
                            return await asyncio.wait_for(asyncio.shield(task), timeout=timeout)
                        except asyncio.TimeoutError:
                            logger.warning("Evaluator 'speech' timed out after %.2fs; storing None.", timeout)
                            return None
                        except Exception as exc:
                            logger.warning("Evaluator 'speech' raised error (%s); storing None.", exc)
                            return None

                    speech_worker_started = True
                    speech_coro = _run_async_speech_with_timeout()
                else:
                    speech_worker_started = True
                    speech_coro = _run_with_timeout(
                        _run_speech_and_cleanup,
                        (evaluate_speech_fn, temp_audio_path, transcript),
                        timeout,
                        "speech",
                    )
            else:
                speech_coro = _noop()

            visual_coro = (
                _run_with_timeout(evaluate_visual_fn, (landmark_dict,), timeout, "visual")
                if (camera_opt_in and landmark_dict is not None)
                else _noop()
            )

            content_res, comm_res, speech_res, visual_res = await asyncio.gather(
                _run_with_timeout(
                    evaluate_content_fn,
                    (question_text, transcript, expected_points),
                    timeout,
                    "content",
                ),
                _run_with_timeout(
                    evaluate_communication_fn,
                    (transcript,),
                    timeout,
                    "communication",
                ),
                speech_coro,
                visual_coro,
                return_exceptions=True,
            )
        finally:
            if temp_audio_path and not speech_worker_started:
                _safe_remove_file(temp_audio_path)

        content_dict = content_res if isinstance(content_res, dict) else {}
        comm_dict = comm_res if isinstance(comm_res, dict) else {}
        speech_dict = speech_res if isinstance(speech_res, dict) else None
        visual_dict = visual_res if (camera_opt_in and isinstance(visual_res, dict)) else None

        bg_db = session_factory()
        try:
            answer_row = bg_db.query(InterviewAnswer).filter(InterviewAnswer.id == answer_id).first()
            if not answer_row:
                logger.warning("Background evaluation could not find InterviewAnswer %s", answer_id)
                return
            answer_row.content_score = content_dict.get("score")
            answer_row.content_reasoning = content_dict.get("reasoning")
            answer_row.comm_score = comm_dict.get("score")
            answer_row.comm_notes = comm_dict.get("notes")
            answer_row.speech_json = speech_dict
            answer_row.visual_json = visual_dict
            bg_db.commit()
        except SQLAlchemyError:
            bg_db.rollback()
            logger.exception("Failed to persist background evaluator scores for answer %s", answer_id)
        finally:
            bg_db.close()
    finally:
        if pending_eval is not None:
            pending_eval.mark_done()


async def process_interview_answer(
    *,
    interview: InterviewSession,
    question_id: int,
    answer_text: Optional[str],
    landmarks: Optional[str],
    audio: Optional[UploadFile],
    db: Session,
    background_tasks: BackgroundTasks,
    is_follow_up: bool = False,
    probe_type: Optional[str] = None,
    transcribe_fn: Callable[[str], Dict[str, Any]] = default_transcribe,
    decide_next_fn: Callable[..., Dict[str, Any]] = default_decide_next,
    evaluate_content_fn: Callable[[str, str, List[str]], Any] = default_evaluate_content,
    evaluate_communication_fn: Callable[[str], Any] = default_evaluate_communication,
    evaluate_speech_fn: Callable[[str, str], Any] = default_evaluate_speech,
    evaluate_visual_fn: Callable[[Dict[str, Any]], Any] = default_evaluate_visual,
) -> AnswerSubmitResponse:
    """Coordinate a single interview turn without blocking on evaluators."""
    if interview.status == "finished":
        raise OrchestratorError(
            status_code=status.HTTP_409_CONFLICT,
            message="This interview has already finished. Start a new interview to continue.",
            code="INTERVIEW_FINISHED",
        )

    question = (
        db.query(InterviewQuestion)
        .filter(
            InterviewQuestion.id == question_id,
            InterviewQuestion.interview_id == interview.id,
        )
        .first()
    )
    if not question:
        raise OrchestratorError(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Question {question_id} not found for interview {interview.id}.",
            code="QUESTION_NOT_FOUND",
        )

    validated_probe_type: Optional[str] = None
    if probe_type and probe_type.strip():
        try:
            validated_probe_type = ProbeTypeEnum(probe_type.strip()).value
        except ValueError:
            raise OrchestratorError(
                status_code=status.HTTP_400_BAD_REQUEST,
                message=f"Invalid probe_type '{probe_type}'.",
                code="INVALID_PROBE_TYPE",
            )

    temp_path: Optional[str] = None
    audio_handed_off = False
    try:
        final_text = (answer_text or "").strip()

        if audio is not None:
            temp_path = await _save_temp_audio(audio)
            if not final_text:
                try:
                    stt_result = await _invoke_callable(transcribe_fn, temp_path)
                    final_text = str((stt_result or {}).get("transcript") or "").strip()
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
                    raise OrchestratorError(error_status, exc.message, exc.code) from exc
                except Exception as exc:
                    logger.exception("STT failed during turn answer for interview %s", interview.id)
                    raise OrchestratorError(
                        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                        message="Audio transcription failed.",
                        code="TRANSCRIPTION_FAILED",
                    ) from exc

        questions = (
            db.query(InterviewQuestion)
            .filter(InterviewQuestion.interview_id == interview.id)
            .order_by(InterviewQuestion.order_index.asc(), InterviewQuestion.id.asc())
            .all()
        )
        answers = (
            db.query(InterviewAnswer)
            .filter(InterviewAnswer.interview_id == interview.id)
            .order_by(InterviewAnswer.created_at.asc(), InterviewAnswer.id.asc())
            .all()
        )
        profile = (
            db.query(CandidateProfile)
            .filter(CandidateProfile.session_id == interview.session_id)
            .first()
        )

        prior_for_question = [a for a in answers if a.question_id == question_id]
        computed_is_follow_up, parent_answer_id, follow_up_depth = calculate_follow_up_state(
            prior_for_question,
            is_follow_up_hint=is_follow_up,
        )
        history = build_dialogue_history(questions, answers)
        context = build_dialogue_context(interview, questions, question, answers, profile)

        question_payload = {
            "id": question.id,
            "question_text": question.question_text,
            "based_on": question.based_on,
            "type": question.type,
            "intent": question.intent,
            "expected_points": question.expected_points or [],
            "order_index": question.order_index,
        }

        decision = await _invoke_callable(
            decide_next_fn,
            question_payload,
            final_text,
            history,
            context,
            follow_up_depth,
        )

        time_expired = context["remaining_time_seconds"] <= 0.0
        action = str(decision["action"])
        if time_expired and action != DialogueActionEnum.END.value:
            action = DialogueActionEnum.END.value
            decision = {
                "action": DialogueActionEnum.END.value,
                "probe_type": None,
                "ack": decision.get("ack") or "Thank you for your response.",
                "spoken_text": "We have reached the end of our interview time. Thank you for your time today.",
            }

        if action == DialogueActionEnum.REPEAT.value:
            return AnswerSubmitResponse(
                transcript=final_text,
                action=DialogueActionEnum.REPEAT,
                ack=decision["ack"],
                spoken_text=decision["spoken_text"],
                question_id=question_id,
                probe_type=None,
            )

        answer_record = InterviewAnswer(
            interview_id=interview.id,
            question_id=question_id,
            is_follow_up=computed_is_follow_up,
            parent_answer_id=parent_answer_id,
            probe_type=validated_probe_type if computed_is_follow_up else None,
            transcript=final_text,
        )
        db.add(answer_record)

        if action == DialogueActionEnum.END.value or time_expired:
            interview.status = "finished"
            interview.ended_at = interview.ended_at or datetime.utcnow()

        try:
            db.commit()
            db.refresh(answer_record)
        except SQLAlchemyError as exc:
            db.rollback()
            logger.exception("Failed to persist InterviewAnswer for interview %s", interview.id)
            raise OrchestratorError(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                message="Failed to persist interview answer.",
                code="ANSWER_PERSISTENCE_FAILED",
            ) from exc

        session_factory = sessionmaker(autocommit=False, autoflush=False, bind=db.get_bind())
        landmark_dict = _parse_landmarks(landmarks, bool(interview.camera_opt_in))

        pending_eval = register_pending_evaluation(interview.id)
        try:
            background_tasks.add_task(
                run_background_evaluations,
                answer_record.id,
                question.question_text,
                question.expected_points or [],
                final_text,
                temp_path,
                landmark_dict,
                bool(interview.camera_opt_in),
                session_factory,
                evaluate_content_fn=evaluate_content_fn,
                evaluate_communication_fn=evaluate_communication_fn,
                evaluate_speech_fn=evaluate_speech_fn,
                evaluate_visual_fn=evaluate_visual_fn,
                pending_eval=pending_eval,
            )
        except Exception:
            pending_eval.mark_done()
            raise
        audio_handed_off = True

        return AnswerSubmitResponse(
            transcript=final_text,
            action=decision["action"],
            ack=decision["ack"],
            spoken_text=decision["spoken_text"],
            question_id=question_id,
            probe_type=decision.get("probe_type"),
        )
    finally:
        if not audio_handed_off:
            _safe_remove_file(temp_path)
