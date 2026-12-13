import asyncio
import json
import os
import threading
import time
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import Mock

import pytest
from sqlalchemy.orm import sessionmaker

from app.api.v1 import interview as interview_routes
from app.core.config import settings
from app.models.interview import InterviewAnswer, InterviewQuestion, InterviewSession
from app.models.profile import CandidateProfile
from app.services import interview_orchestrator, llm_service
from app.services.stt_service import STTError


BASE = "/api/v1/interview/ai"


def _create_interview(db_session, *, session_id=1, user_id=1, camera_opt_in=False, status="in_progress", minutes_ago=2, num_questions=3):
    profile = db_session.query(CandidateProfile).filter_by(session_id=session_id).first()
    if not profile:
        profile = CandidateProfile(
            session_id=session_id,
            user_id=user_id,
            target_role="Backend Engineer",
            job_description="Design scalable Python/FastAPI APIs with PostgreSQL.",
            resume_text="Built FastAPI microservices and PostgreSQL indexing pipelines.",
        )
        db_session.add(profile)

    interview = InterviewSession(
        session_id=session_id,
        mode="ai",
        camera_opt_in=camera_opt_in,
        status=status,
        started_at=datetime.utcnow() - timedelta(minutes=minutes_ago),
        ended_at=datetime.utcnow() if status == "finished" else None,
    )
    interview.questions = [
        InterviewQuestion(
            question_text=f"Question {i}: How do you scale service {i}?",
            based_on="Job description: FastAPI",
            type="technical",
            intent="Assess architecture",
            expected_points=["Caching", "Indexing"],
            order_index=i,
        )
        for i in range(num_questions)
    ]
    db_session.add(interview)
    db_session.commit()
    db_session.refresh(interview)
    return interview


def _valid_landmarks_payload():
    face = [{"x": 0.5, "y": 0.5} for _ in range(264)]
    face[1] = {"x": 0.50, "y": 0.5}
    face[33] = {"x": 0.40, "y": 0.5}
    face[263] = {"x": 0.60, "y": 0.5}
    return json.dumps({"landmarks": face, "metrics": {"faceDetected": True}})


@pytest.fixture
def patched_agents(monkeypatch):
    transcribe = Mock(return_value={"transcript": "Transcribed answer from audio.", "duration_sec": 4.2, "language": "en"})
    decide = Mock(return_value={
        "action": "next",
        "probe_type": None,
        "ack": "Got it.",
        "spoken_text": "Moving to the next question.",
    })
    content = Mock(return_value={"score": 8.0, "reasoning": "Covered indexing and caching."})
    comm = Mock(return_value={"score": 8.5, "notes": "Clear structure."})
    speech = Mock(return_value={"score": 7.5, "wpm": 130.0, "filler_count": 1, "pitch_variation": 22.0})
    visual = Mock(return_value={"score": 9.0, "eye_contact_pct": 90, "posture_stability": None, "gesture_frequency": None})

    monkeypatch.setattr(interview_routes, "transcribe", transcribe)
    monkeypatch.setattr(interview_routes, "decide_next", decide)
    monkeypatch.setattr(interview_routes, "evaluate_content", content)
    monkeypatch.setattr(interview_routes, "evaluate_communication", comm)
    monkeypatch.setattr(interview_routes, "evaluate_speech", speech)
    monkeypatch.setattr(interview_routes, "evaluate_visual", visual)

    return {
        "transcribe": transcribe,
        "decide_next": decide,
        "evaluate_content": content,
        "evaluate_communication": comm,
        "evaluate_speech": speech,
        "evaluate_visual": visual,
    }


def test_text_only_answer_and_main_question_persistence(client, db_session, patched_agents):
    interview = _create_interview(db_session)
    q0 = interview.questions[0]

    resp = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q0.id, "answer_text": "We added Redis caching and B-tree indexes."},
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["transcript"] == "We added Redis caching and B-tree indexes."
    assert body["action"] == "next"
    assert body["question_id"] == q0.id
    assert body["probe_type"] is None

    patched_agents["transcribe"].assert_not_called()
    patched_agents["evaluate_speech"].assert_not_called()
    patched_agents["evaluate_visual"].assert_not_called()

    db_session.expire_all()
    ans = db_session.query(InterviewAnswer).filter_by(interview_id=interview.id).one()
    assert ans.is_follow_up is False
    assert ans.parent_answer_id is None
    assert ans.probe_type is None
    assert ans.content_score == 8.0
    assert ans.comm_score == 8.5
    assert ans.speech_json is None
    assert ans.visual_json is None


def test_audio_only_answer_calls_stt_and_cleans_up(client, db_session, patched_agents):
    interview = _create_interview(db_session)
    q0 = interview.questions[0]
    seen_paths = []

    def speech_stub(path, transcript):
        seen_paths.append(Path(path))
        assert Path(path).read_bytes() == b"webm-audio-bytes"
        assert transcript == "Transcribed answer from audio."
        return {"score": 7.9, "wpm": 125.0, "filler_count": 0, "pitch_variation": 20.0}

    patched_agents["evaluate_speech"].side_effect = speech_stub

    resp = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q0.id},
        files={"audio": ("turn.webm", b"webm-audio-bytes", "audio/webm")},
    )

    assert resp.status_code == 200
    assert resp.json()["transcript"] == "Transcribed answer from audio."
    patched_agents["transcribe"].assert_called_once()
    assert len(seen_paths) == 1
    assert not seen_paths[0].exists()

    db_session.expire_all()
    ans = db_session.query(InterviewAnswer).filter_by(interview_id=interview.id).one()
    assert ans.speech_json["score"] == 7.9


def test_audio_and_text_together_keeps_text_and_evaluates_speech(client, db_session, patched_agents):
    interview = _create_interview(db_session)
    q0 = interview.questions[0]

    resp = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q0.id, "answer_text": "Pre-transcribed frontend text."},
        files={"audio": ("turn.webm", b"webm-bytes", "audio/webm")},
    )

    assert resp.status_code == 200
    assert resp.json()["transcript"] == "Pre-transcribed frontend text."
    patched_agents["transcribe"].assert_not_called()
    patched_agents["evaluate_speech"].assert_called_once()
    audio_path_arg = patched_agents["evaluate_speech"].call_args.args[0]
    assert not os.path.exists(audio_path_arg)


def test_stt_failure_returns_error_and_cleans_temp_file(client, db_session, patched_agents, monkeypatch):
    interview = _create_interview(db_session)
    q0 = interview.questions[0]
    captured_paths = []

    def fail_stt(path):
        captured_paths.append(Path(path))
        assert Path(path).exists()
        raise STTError("Empty speech signal.", "EMPTY_AUDIO")

    monkeypatch.setattr(interview_routes, "transcribe", fail_stt)

    resp = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q0.id},
        files={"audio": ("turn.webm", b"webm-bytes", "audio/webm")},
    )

    assert resp.status_code == 400
    assert resp.json()["code"] == "EMPTY_AUDIO"
    assert len(captured_paths) == 1 and not captured_paths[0].exists()
    assert db_session.query(InterviewAnswer).count() == 0


def test_empty_transcript_handled_safely(client, db_session, patched_agents):
    interview = _create_interview(db_session)
    q0 = interview.questions[0]
    patched_agents["transcribe"].return_value = {"transcript": "", "duration_sec": 0.2, "language": "en"}
    patched_agents["decide_next"].return_value = {
        "action": "follow_up",
        "probe_type": "clarify",
        "ack": "Take your time.",
        "spoken_text": "Could you share your thoughts on the question?",
    }

    resp = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q0.id},
        files={"audio": ("turn.webm", b"silence", "audio/webm")},
    )

    assert resp.status_code == 200
    assert resp.json()["transcript"] == ""
    assert resp.json()["action"] == "follow_up"


def test_invalid_question_or_wrong_interview_rejected(client, db_session, patched_agents):
    i1 = _create_interview(db_session, session_id=1, user_id=1)
    client.use_session(2)
    i2 = _create_interview(db_session, session_id=2, user_id=2)
    client.use_session(1)

    wrong_q = client.post(
        f"{BASE}/{i1.id}/answer",
        data={"question_id": i2.questions[0].id, "answer_text": "My answer"},
    )
    assert wrong_q.status_code == 404
    assert wrong_q.json()["code"] == "QUESTION_NOT_FOUND"

    missing_q = client.post(
        f"{BASE}/{i1.id}/answer",
        data={"question_id": 999999, "answer_text": "My answer"},
    )
    assert missing_q.status_code == 404
    assert missing_q.json()["code"] == "QUESTION_NOT_FOUND"


def test_followup_depth_parent_chain_probe_type_and_history(client, db_session, patched_agents):
    interview = _create_interview(db_session)
    q0, q1 = interview.questions[0], interview.questions[1]

    # Turn 0: Main answer -> depth 0, is_follow_up=False, triggers follow_up (clarify)
    patched_agents["decide_next"].return_value = {
        "action": "follow_up",
        "probe_type": "clarify",
        "ack": "Okay.",
        "spoken_text": "Which cache eviction policy did you use?",
    }
    r0 = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q0.id, "answer_text": "We used Redis."},
    )
    assert r0.status_code == 200 and r0.json()["action"] == "follow_up"
    assert patched_agents["decide_next"].call_args.args[4] == 0  # depth=0

    # Turn 1: First follow-up -> depth 1, parent is main answer, triggers follow_up (deepen)
    patched_agents["decide_next"].return_value = {
        "action": "follow_up",
        "probe_type": "deepen",
        "ack": "Makes sense.",
        "spoken_text": "How did you handle cache stampedes?",
    }
    r1 = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q0.id, "answer_text": "We used LRU eviction.", "probe_type": "clarify"},
    )
    assert r1.status_code == 200 and r1.json()["action"] == "follow_up"
    assert patched_agents["decide_next"].call_args.args[4] == 1  # depth=1

    # Turn 2: Second follow-up -> depth 2, parent is first follow-up
    patched_agents["decide_next"].return_value = {
        "action": "next",
        "probe_type": None,
        "ack": "Thank you.",
        "spoken_text": "Let's move on.",
    }
    r2 = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q0.id, "answer_text": "We used singleflight locks.", "probe_type": "deepen"},
    )
    assert r2.status_code == 200 and r2.json()["action"] == "next"
    call_args = patched_agents["decide_next"].call_args.args
    assert call_args[4] == 2  # depth=2
    history = call_args[2]
    assert len(history) == 2
    assert history[0]["answer"] == "We used Redis."
    assert history[1]["answer"] == "We used LRU eviction."
    assert history[1]["is_follow_up"] is True

    # Next main question -> depth resets to 0
    r3 = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q1.id, "answer_text": "We shard PostgreSQL by tenant ID."},
    )
    assert r3.status_code == 200
    assert patched_agents["decide_next"].call_args.args[4] == 0

    db_session.expire_all()
    q0_answers = (
        db_session.query(InterviewAnswer)
        .filter_by(interview_id=interview.id, question_id=q0.id)
        .order_by(InterviewAnswer.id.asc())
        .all()
    )
    assert len(q0_answers) == 3
    a_main, a_fu1, a_fu2 = q0_answers
    assert (a_main.is_follow_up, a_main.parent_answer_id, a_main.probe_type) == (False, None, None)
    assert (a_fu1.is_follow_up, a_fu1.parent_answer_id, a_fu1.probe_type) == (True, a_main.id, "clarify")
    assert (a_fu2.is_follow_up, a_fu2.parent_answer_id, a_fu2.probe_type) == (True, a_main.id, "deepen")


def test_followup_without_main_answer_returns_missing_parent(client, db_session, patched_agents):
    interview = _create_interview(db_session)
    q0 = interview.questions[0]

    resp = client.post(
        f"{BASE}/{interview.id}/answer",
        data={
            "question_id": q0.id,
            "answer_text": "Trying follow-up first.",
            "is_follow_up": "true",
            "probe_type": "clarify",
        },
    )

    assert resp.status_code == 409
    assert resp.json()["code"] == "MISSING_PARENT"
    assert db_session.query(InterviewAnswer).filter_by(interview_id=interview.id).count() == 0


def test_real_dialogue_agent_followup_limit_enforced_through_orchestrator(client, db_session, monkeypatch):
    interview = _create_interview(db_session)
    q0 = interview.questions[0]
    main_ans = InterviewAnswer(interview_id=interview.id, question_id=q0.id, is_follow_up=False, transcript="Initial.")
    db_session.add(main_ans)
    db_session.flush()
    fu1 = InterviewAnswer(interview_id=interview.id, question_id=q0.id, is_follow_up=True, parent_answer_id=main_ans.id, transcript="Follow-up 1.")
    db_session.add(fu1)
    db_session.commit()

    llm_mock = Mock()
    monkeypatch.setattr(llm_service, "generate_json", llm_mock)
    monkeypatch.setattr(interview_routes, "evaluate_content", Mock(return_value={"score": 7.0, "reasoning": "ok"}))
    monkeypatch.setattr(interview_routes, "evaluate_communication", Mock(return_value={"score": 7.5, "notes": "ok"}))

    resp = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q0.id, "answer_text": "Second follow-up answer."},
    )
    assert resp.status_code == 200
    assert resp.json()["action"] == "next"
    assert resp.json()["probe_type"] is None
    llm_mock.assert_not_called()


def test_repeat_action_does_not_persist_or_run_evaluators(client, db_session, patched_agents):
    interview = _create_interview(db_session)
    q0 = interview.questions[0]
    patched_agents["decide_next"].return_value = {
        "action": "repeat",
        "probe_type": None,
        "ack": "Certainly.",
        "spoken_text": q0.question_text,
    }

    resp = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q0.id, "answer_text": "Could you repeat that?"},
        files={"audio": ("repeat.webm", b"webm", "audio/webm")},
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["action"] == "repeat"
    assert body["spoken_text"] == q0.question_text
    assert body["probe_type"] is None
    assert db_session.query(InterviewAnswer).filter_by(interview_id=interview.id).count() == 0
    patched_agents["evaluate_content"].assert_not_called()
    patched_agents["evaluate_communication"].assert_not_called()
    patched_agents["evaluate_speech"].assert_not_called()


def test_end_action_transitions_interview_to_finished(client, db_session, patched_agents):
    interview = _create_interview(db_session, num_questions=1)
    q0 = interview.questions[0]
    patched_agents["decide_next"].return_value = {
        "action": "end",
        "probe_type": None,
        "ack": "Thank you.",
        "spoken_text": "That concludes the interview.",
    }

    resp = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q0.id, "answer_text": "Final answer."},
    )

    assert resp.status_code == 200
    assert resp.json()["action"] == "end"
    db_session.refresh(interview)
    assert interview.status == "finished"
    assert interview.ended_at is not None


def test_thirty_minute_budget_enforced_from_original_started_at(client, db_session, patched_agents):
    interview = _create_interview(db_session, minutes_ago=31, num_questions=5)
    original_start = interview.started_at
    q0 = interview.questions[0]
    # Even if mocked decide_next tries to continue, orchestrator must enforce the 30-min ceiling
    patched_agents["decide_next"].return_value = {
        "action": "follow_up",
        "probe_type": "clarify",
        "ack": "Okay.",
        "spoken_text": "More detail?",
    }

    resp = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q0.id, "answer_text": "Some answer."},
    )

    assert resp.status_code == 200
    assert resp.json()["action"] == "end"
    assert resp.json()["probe_type"] is None
    ctx = patched_agents["decide_next"].call_args.args[3]
    assert ctx["elapsed_seconds"] >= settings.INTERVIEW_TIME_BUDGET_SECONDS
    assert ctx["remaining_time_seconds"] == 0.0

    db_session.refresh(interview)
    assert interview.started_at == original_start  # timer was NOT reset
    assert interview.status == "finished"
    assert interview.ended_at is not None


def test_total_turn_budget_reaches_dialogue_agent_and_ends(client, db_session, monkeypatch):
    interview = _create_interview(db_session, minutes_ago=5, num_questions=5)
    q0 = interview.questions[0]
    # Seed 19 prior turns -> current turn is #20 (== INTERVIEW_MAX_TOTAL_TURNS)
    for i in range(19):
        db_session.add(InterviewAnswer(
            interview_id=interview.id,
            question_id=interview.questions[i % len(interview.questions)].id,
            is_follow_up=False,
            transcript=f"Prior answer {i}",
        ))
    db_session.commit()

    monkeypatch.setattr(llm_service, "generate_json", Mock())
    monkeypatch.setattr(interview_routes, "evaluate_content", Mock(return_value={"score": 8.0, "reasoning": "ok"}))
    monkeypatch.setattr(interview_routes, "evaluate_communication", Mock(return_value={"score": 8.0, "notes": "ok"}))

    resp = client.post(
        f"{BASE}/{interview.id}/answer",
        data={"question_id": q0.id, "answer_text": "Turn 20 answer."},
    )

    assert resp.status_code == 200
    assert resp.json()["action"] == "end"
    db_session.refresh(interview)
    assert interview.status == "finished"


def test_camera_opt_in_disabled_vs_enabled_with_landmarks(client, db_session, patched_agents):
    # 1. Camera disabled -> visual evaluator not called, visual_json is None
    i_off = _create_interview(db_session, session_id=1, user_id=1, camera_opt_in=False)
    r_off = client.post(
        f"{BASE}/{i_off.id}/answer",
        data={
            "question_id": i_off.questions[0].id,
            "answer_text": "Answer without camera.",
            "landmarks": _valid_landmarks_payload(),
        },
    )
    assert r_off.status_code == 200
    patched_agents["evaluate_visual"].assert_not_called()
    ans_off = db_session.query(InterviewAnswer).filter_by(interview_id=i_off.id).one()
    assert ans_off.visual_json is None

    # 2. Camera enabled + valid landmarks -> visual evaluator called and stored
    i_on = _create_interview(db_session, session_id=1, user_id=1, camera_opt_in=True)
    r_on = client.post(
        f"{BASE}/{i_on.id}/answer",
        data={
            "question_id": i_on.questions[0].id,
            "answer_text": "Answer with camera.",
            "landmarks": _valid_landmarks_payload(),
        },
    )
    assert r_on.status_code == 200
    patched_agents["evaluate_visual"].assert_called_once()
    db_session.expire_all()
    ans_on = db_session.query(InterviewAnswer).filter_by(interview_id=i_on.id).one()
    assert ans_on.visual_json["eye_contact_pct"] == 90


def test_ownership_and_finished_interview_rejection(client, db_session, patched_agents):
    client.use_session(2)
    other_interview = _create_interview(db_session, session_id=2, user_id=2)
    client.use_session(1)

    unowned = client.post(
        f"{BASE}/{other_interview.id}/answer",
        data={"question_id": other_interview.questions[0].id, "answer_text": "Hi"},
    )
    assert unowned.status_code == 404
    assert unowned.json()["code"] == "INTERVIEW_NOT_FOUND"

    finished = _create_interview(db_session, session_id=1, user_id=1, status="finished")
    resp_fin = client.post(
        f"{BASE}/{finished.id}/answer",
        data={"question_id": finished.questions[0].id, "answer_text": "Late answer"},
    )
    assert resp_fin.status_code == 409
    assert resp_fin.json()["code"] == "INTERVIEW_FINISHED"


@pytest.mark.anyio
async def test_evaluator_timeout_failure_isolation_and_deferred_audio_cleanup(db_session, tmp_path):
    interview = _create_interview(db_session, camera_opt_in=True)
    q0 = interview.questions[0]
    ans = InterviewAnswer(interview_id=interview.id, question_id=q0.id, transcript="Answer text")
    db_session.add(ans)
    db_session.commit()
    db_session.refresh(ans)

    audio_file = tmp_path / "slow_speech.webm"
    audio_file.write_bytes(b"audio-payload")

    speech_started = threading.Event()
    allow_speech_finish = threading.Event()

    def slow_speech(path, transcript):
        speech_started.set()
        assert allow_speech_finish.wait(timeout=2.0)
        # File must STILL exist while worker thread is reading it after asyncio timeout
        assert Path(path).read_bytes() == b"audio-payload"
        return {"score": 7.0, "wpm": 110.0, "filler_count": 0, "pitch_variation": 15.0}

    def failing_comm(answer):
        raise RuntimeError("LLM communication failure")

    def ok_content(question, answer, expected):
        return {"score": 8.2, "reasoning": "Solid answer."}

    def ok_visual(landmarks):
        return {"score": 9.1, "eye_contact_pct": 91, "posture_stability": None, "gesture_frequency": None}

    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=db_session.get_bind())

    bg_task = asyncio.create_task(
        interview_orchestrator.run_background_evaluations(
            ans.id,
            q0.question_text,
            [],
            "Answer text",
            str(audio_file),
            {"opted_in": True},
            True,
            session_factory,
            evaluate_content_fn=ok_content,
            evaluate_communication_fn=failing_comm,
            evaluate_speech_fn=slow_speech,
            evaluate_visual_fn=ok_visual,
            timeout_seconds=0.05,
        )
    )

    # Wait until the worker enters slow_speech, then await background completion after 0.05s timeout
    await asyncio.to_thread(speech_started.wait, 1.0)
    await bg_task

    # Timed-out speech and failed communication must store None without blocking content/visual
    db_session.expire_all()
    refreshed = db_session.get(InterviewAnswer, ans.id)
    assert refreshed.content_score == 8.2
    assert refreshed.content_reasoning == "Solid answer."
    assert refreshed.comm_score is None
    assert refreshed.speech_json is None
    assert refreshed.visual_json == {"score": 9.1, "eye_contact_pct": 91, "posture_stability": None, "gesture_frequency": None}

    # Crucially, audio file was NOT deleted prematurely while slow_speech was still blocked
    assert audio_file.exists()

    # Unblock the worker thread and verify cleanup completes afterward
    allow_speech_finish.set()
    for _ in range(40):
        if not audio_file.exists():
            break
        await asyncio.sleep(0.025)
    assert not audio_file.exists()


@pytest.mark.anyio
async def test_orchestrator_returns_before_slow_evaluators_finish(db_session):
    from fastapi import BackgroundTasks

    interview = _create_interview(db_session)
    q0 = interview.questions[0]
    bg_tasks = BackgroundTasks()
    eval_ran = []

    def slow_eval(*args):
        time.sleep(0.2)
        eval_ran.append(True)
        return {"score": 8.0, "reasoning": "ok"}

    start = time.monotonic()
    try:
        resp = await interview_orchestrator.process_interview_answer(
            interview=interview,
            question_id=q0.id,
            answer_text="My fast answer",
            landmarks=None,
            audio=None,
            db=db_session,
            background_tasks=bg_tasks,
            decide_next_fn=lambda q, a, h, c, d: {
                "action": "next",
                "probe_type": None,
                "ack": "Great.",
                "spoken_text": "Next question.",
            },
            evaluate_content_fn=slow_eval,
            evaluate_communication_fn=lambda a: {"score": 8.0, "notes": "Clear"},
        )
        elapsed = time.monotonic() - start

        assert resp.action.value == "next"
        assert elapsed < 0.15
        assert eval_ran == []
        assert len(bg_tasks.tasks) == 1
        assert interview_orchestrator.pending_evaluation_count(interview.id) == 1
    finally:
        interview_orchestrator.clear_pending_evaluations(interview.id)


@pytest.mark.anyio
async def test_finish_waits_for_final_evaluator_taking_over_600ms(client, db_session, monkeypatch):
    import httpx
    from app.main import app
    from app.models.interview_report import InterviewReport

    interview = _create_interview(db_session, num_questions=1)
    q0 = interview.questions[0]
    ans = InterviewAnswer(interview_id=interview.id, question_id=q0.id, transcript="Final answer.")
    db_session.add(ans)
    db_session.commit()
    db_session.refresh(ans)

    eval_started = asyncio.Event()
    eval_finished = asyncio.Event()

    async def slow_content(q, a, expected):
        eval_started.set()
        await asyncio.sleep(0.75)
        eval_finished.set()
        return {"score": 8.4, "reasoning": "Thorough explanation after >600ms."}

    async def fast_comm(a):
        return {"score": 9.0, "notes": "Concise and clear."}

    monkeypatch.setattr(
        llm_service,
        "generate_json",
        Mock(return_value={
            "strengths": ["Clear final answer"],
            "weaknesses": [],
            "advice": "Keep it up.",
        }),
    )

    pending_eval = interview_orchestrator.register_pending_evaluation(interview.id)
    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=db_session.get_bind())
    bg_task = asyncio.create_task(
        interview_orchestrator.run_background_evaluations(
            ans.id,
            q0.question_text,
            q0.expected_points or [],
            "Final answer.",
            None,
            None,
            False,
            session_factory,
            evaluate_content_fn=slow_content,
            evaluate_communication_fn=fast_comm,
            pending_eval=pending_eval,
        )
    )

    try:
        await asyncio.wait_for(eval_started.wait(), timeout=2.0)
        assert not eval_finished.is_set()

        headers = {"Authorization": client.headers["Authorization"]}
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://testserver",
            headers=headers,
        ) as async_client:
            finish_resp = await async_client.post(f"{BASE}/{interview.id}/finish")
            assert finish_resp.status_code == 200
            assert eval_finished.is_set()
            body = finish_resp.json()
            assert body["overall_score"] == 8.7

            report_resp = await async_client.get(f"/api/v1/interview/report/{interview.session_id}")
            assert report_resp.status_code == 200
            report_body = report_resp.json()
            assert report_body["overall_score"] == 8.7
            assert report_body["per_question"][0]["content_score"] == 8.4
            assert report_body["per_question"][0]["comm_score"] == 9.0

        assert db_session.query(InterviewReport).filter_by(interview_id=interview.id).count() == 1
        assert interview_orchestrator.pending_evaluation_count(interview.id) == 0
    finally:
        await asyncio.gather(bg_task, return_exceptions=True)
        interview_orchestrator.clear_pending_evaluations(interview.id)


@pytest.mark.anyio
async def test_finish_waits_for_staggered_evaluators_and_cleans_audio(client, db_session, tmp_path, monkeypatch):
    import httpx
    from app.main import app

    interview = _create_interview(db_session, camera_opt_in=True, num_questions=1)
    q0 = interview.questions[0]
    ans = InterviewAnswer(interview_id=interview.id, question_id=q0.id, transcript="Staggered turn.")
    db_session.add(ans)
    db_session.commit()
    db_session.refresh(ans)

    audio_file = tmp_path / "staggered_turn.webm"
    audio_file.write_bytes(b"webm-audio-data")

    completion_order = []

    async def staggered_visual(lm):
        await asyncio.sleep(0.05)
        completion_order.append("visual")
        return {"score": 9.0, "eye_contact_pct": 90.0, "posture_stability": None, "gesture_frequency": None}

    async def staggered_content(q, a, expected):
        await asyncio.sleep(0.20)
        completion_order.append("content")
        return {"score": 7.0, "reasoning": "Solid."}

    async def staggered_comm(a):
        await asyncio.sleep(0.45)
        completion_order.append("communication")
        return {"score": 8.0, "notes": "Well structured."}

    async def staggered_speech(path, transcript):
        assert Path(path).read_bytes() == b"webm-audio-data"
        await asyncio.sleep(0.75)
        completion_order.append("speech")
        return {"score": 6.0, "wpm": 125.0, "filler_count": 1, "pitch_variation": 18.0}

    monkeypatch.setattr(
        llm_service,
        "generate_json",
        Mock(return_value={"strengths": ["Clear"], "weaknesses": [], "advice": "Good job."}),
    )

    pending_eval = interview_orchestrator.register_pending_evaluation(interview.id)
    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=db_session.get_bind())
    bg_task = asyncio.create_task(
        interview_orchestrator.run_background_evaluations(
            ans.id,
            q0.question_text,
            [],
            "Staggered turn.",
            str(audio_file),
            {"opted_in": True},
            True,
            session_factory,
            evaluate_content_fn=staggered_content,
            evaluate_communication_fn=staggered_comm,
            evaluate_speech_fn=staggered_speech,
            evaluate_visual_fn=staggered_visual,
            pending_eval=pending_eval,
        )
    )

    try:
        await asyncio.sleep(0.02)
        headers = {"Authorization": client.headers["Authorization"]}
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://testserver",
            headers=headers,
        ) as async_client:
            finish_resp = await async_client.post(f"{BASE}/{interview.id}/finish")
            assert finish_resp.status_code == 200
            assert completion_order == ["visual", "content", "communication", "speech"]
            assert not audio_file.exists()

            report_resp = await async_client.get(f"/api/v1/interview/report/{interview.session_id}")
            assert report_resp.status_code == 200
            report = report_resp.json()
            assert report["overall_score"] == 7.5
            assert report["speech_score"] == 6.0
            assert report["visual_score"] == 9.0
            assert report["per_question"][0]["content_score"] == 7.0
            assert report["per_question"][0]["comm_score"] == 8.0
    finally:
        await asyncio.gather(bg_task, return_exceptions=True)
        interview_orchestrator.clear_pending_evaluations(interview.id)


@pytest.mark.anyio
async def test_finish_handles_evaluator_timeout_and_exception_without_blocking(client, db_session, tmp_path, monkeypatch):
    import httpx
    from app.main import app

    interview = _create_interview(db_session, num_questions=1)
    q0 = interview.questions[0]
    ans = InterviewAnswer(interview_id=interview.id, question_id=q0.id, transcript="Partial failure answer.")
    db_session.add(ans)
    db_session.commit()
    db_session.refresh(ans)

    audio_file = tmp_path / "timeout_turn.webm"
    audio_file.write_bytes(b"slow-speech")
    speech_started = threading.Event()
    allow_speech_exit = threading.Event()

    def timed_out_speech(path, transcript):
        speech_started.set()
        assert allow_speech_exit.wait(timeout=2.0)
        assert Path(path).read_bytes() == b"slow-speech"
        return {"score": 7.2, "wpm": 118.0, "filler_count": 0, "pitch_variation": 14.0}

    def failing_content(q, a, expected):
        raise RuntimeError("Simulated LLM outage")

    async def ok_comm(a):
        await asyncio.sleep(0.05)
        return {"score": 8.6, "notes": "Clear delivery despite partial failure."}

    monkeypatch.setattr(
        llm_service,
        "generate_json",
        Mock(return_value={"strengths": ["Clear"], "weaknesses": [], "advice": "Solid."}),
    )

    pending_eval = interview_orchestrator.register_pending_evaluation(interview.id)
    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=db_session.get_bind())
    bg_task = asyncio.create_task(
        interview_orchestrator.run_background_evaluations(
            ans.id,
            q0.question_text,
            [],
            "Partial failure answer.",
            str(audio_file),
            None,
            False,
            session_factory,
            evaluate_content_fn=failing_content,
            evaluate_communication_fn=ok_comm,
            evaluate_speech_fn=timed_out_speech,
            timeout_seconds=0.15,
            pending_eval=pending_eval,
        )
    )

    try:
        await asyncio.to_thread(speech_started.wait, 1.0)
        headers = {"Authorization": client.headers["Authorization"]}
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://testserver",
            headers=headers,
        ) as async_client:
            finish_resp = await async_client.post(f"{BASE}/{interview.id}/finish")
            assert finish_resp.status_code == 200
            assert finish_resp.json()["overall_score"] == 8.6

            report_resp = await async_client.get(f"/api/v1/interview/report/{interview.session_id}")
            assert report_resp.status_code == 200
            report = report_resp.json()
            assert report["speech_score"] is None
            assert report["per_question"][0]["content_score"] is None
            assert report["per_question"][0]["comm_score"] == 8.6

        # Temp audio remained intact while speech worker was still running; clean up after unblock.
        assert audio_file.exists()
        allow_speech_exit.set()
        for _ in range(40):
            if not audio_file.exists():
                break
            await asyncio.sleep(0.025)
        assert not audio_file.exists()
    finally:
        allow_speech_exit.set()
        await asyncio.gather(bg_task, return_exceptions=True)
        interview_orchestrator.clear_pending_evaluations(interview.id)


@pytest.mark.anyio
async def test_concurrent_and_repeated_finish_requests_produce_single_consistent_report(client, db_session, monkeypatch):
    import httpx
    from app.main import app
    from app.models.interview_report import InterviewReport

    interview = _create_interview(db_session, num_questions=1)
    q0 = interview.questions[0]
    ans = InterviewAnswer(interview_id=interview.id, question_id=q0.id, transcript="Concurrent finish test.")
    db_session.add(ans)
    db_session.commit()
    db_session.refresh(ans)

    report_calls = 0
    original_generate_report = interview_routes.generate_report

    def spy_generate_report(per_question_results):
        nonlocal report_calls
        report_calls += 1
        return original_generate_report(per_question_results)

    monkeypatch.setattr(interview_routes, "generate_report", spy_generate_report)
    monkeypatch.setattr(
        llm_service,
        "generate_json",
        Mock(return_value={"strengths": ["Good"], "weaknesses": [], "advice": "Continue practicing."}),
    )

    async def delayed_content(q, a, expected):
        await asyncio.sleep(0.35)
        return {"score": 8.0, "reasoning": "Good answer."}

    async def delayed_comm(a):
        await asyncio.sleep(0.35)
        return {"score": 8.0, "notes": "Clear."}

    pending_eval = interview_orchestrator.register_pending_evaluation(interview.id)
    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=db_session.get_bind())
    bg_task = asyncio.create_task(
        interview_orchestrator.run_background_evaluations(
            ans.id,
            q0.question_text,
            [],
            "Concurrent finish test.",
            None,
            None,
            False,
            session_factory,
            evaluate_content_fn=delayed_content,
            evaluate_communication_fn=delayed_comm,
            pending_eval=pending_eval,
        )
    )

    try:
        await asyncio.sleep(0.02)
        headers = {"Authorization": client.headers["Authorization"]}
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://testserver",
            headers=headers,
        ) as async_client:
            r1, r2 = await asyncio.gather(
                async_client.post(f"{BASE}/{interview.id}/finish"),
                async_client.post(f"{BASE}/{interview.id}/finish"),
            )
            r3 = await async_client.post(f"{BASE}/{interview.id}/finish")

        assert r1.status_code == 200 and r2.status_code == 200 and r3.status_code == 200
        b1, b2, b3 = r1.json(), r2.json(), r3.json()
        assert b1["report_id"] == b2["report_id"] == b3["report_id"]
        assert b1["overall_score"] == b2["overall_score"] == b3["overall_score"] == 8.0
        assert report_calls == 1
        assert db_session.query(InterviewReport).filter_by(interview_id=interview.id).count() == 1
        assert interview_orchestrator.pending_evaluation_count(interview.id) == 0
    finally:
        await asyncio.gather(bg_task, return_exceptions=True)
        interview_orchestrator.clear_pending_evaluations(interview.id)
