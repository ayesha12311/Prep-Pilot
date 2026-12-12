"""Auth dependencies: who is calling, and does this resource belong to them?

Ownership failures return 404 (not 403) so other users' ids are never revealed.
"""
import calendar
import uuid

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.aptitude_test_session import AptitudeTestSession
from app.models.session import Session as CandidateSession
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if creds is None:
        raise _unauthorized("Not authenticated")
    try:
        data = jwt.decode(creds.credentials, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id = int(data["sub"])
    except (JWTError, KeyError, ValueError, TypeError):
        raise _unauthorized("Invalid or expired token.")

    # The 60-second OAuth sign-in code must never work as a login token.
    # Tokens with no typ were issued before this change and are still accepted.
    if data.get("typ", "access") != "access":
        raise _unauthorized("Invalid or expired token.")

    user = db.get(User, user_id)
    if not user:
        raise _unauthorized("Invalid or expired token.")

    # Tokens issued before the last password change are no longer valid.
    if user.password_changed_at is not None:
        changed = calendar.timegm(user.password_changed_at.utctimetuple())
        if int(data.get("iat", 0)) < changed:
            raise _unauthorized("Password was changed. Please log in again.")
    return user


def get_active_session(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CandidateSession:
    """The user's latest active candidate session (created if they have none)."""
    session = (
        db.query(CandidateSession)
        .filter(CandidateSession.user_id == user.id, CandidateSession.status == "active")
        .order_by(CandidateSession.id.desc())
        .first()
    )
    if not session:
        session = CandidateSession(user_id=user.id, session_token=str(uuid.uuid4()))
        db.add(session)
        db.commit()
        db.refresh(session)
    return session


def owned_session_or_404(db: Session, user: User, session_id: int) -> CandidateSession:
    """Plain helper for endpoints where session_id comes from the request body."""
    session = db.query(CandidateSession).filter(CandidateSession.id == session_id).first()
    if not session or session.user_id != user.id:
        raise HTTPException(status_code=404, detail="Session not found.")
    return session


def get_owned_session(
    session_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CandidateSession:
    return owned_session_or_404(db, user, session_id)


def get_owned_test_session(
    test_session_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AptitudeTestSession:
    """Aptitude test session -> candidate session -> user."""
    test = db.query(AptitudeTestSession).filter(AptitudeTestSession.id == test_session_id).first()
    parent = db.query(CandidateSession).filter(CandidateSession.id == test.session_id).first() if test else None
    if not parent or parent.user_id != user.id:
        raise HTTPException(status_code=404, detail="Test session not found.")
    return test
