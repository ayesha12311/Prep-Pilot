"""Development only. Run from backend with python -m scripts.seed_room_demo SESSION_ID."""

import argparse
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from app.core.database import SessionLocal
from app.models import HumanInterview, InterviewerSlot, Session as CandidateSession


def main():
    parser = argparse.ArgumentParser(description="Create one development interview room.")
    parser.add_argument("session_id", type=int, help="Existing candidate session ID")
    args = parser.parse_args()

    with SessionLocal.begin() as db:
        if db.get(CandidateSession, args.session_id) is None:
            parser.error(f"Candidate session {args.session_id} does not exist.")

        now = datetime.now(timezone.utc).replace(tzinfo=None)
        slot = InterviewerSlot(
            interviewer_id=1,
            start_time=now + timedelta(minutes=2),
            end_time=now + timedelta(minutes=32),
            status="booked",
        )
        interview = HumanInterview(
            session_id=args.session_id,
            slot=slot,
            interviewer_id=slot.interviewer_id,
            purpose="practice",
            room_name=f"preppilot-{uuid4()}",
            status="scheduled",
            scheduled_start=slot.start_time,
        )
        db.add(interview)
        db.flush()
        interview_id = interview.id

    print(f"human_interview_id: {interview_id}")
    print(f"/interview/human/room/{interview_id}")


if __name__ == "__main__":
    main()
