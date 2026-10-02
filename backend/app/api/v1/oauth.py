import secrets
import uuid
from datetime import datetime, timedelta
from urllib.parse import urlencode

from authlib.integrations.starlette_client import OAuthError
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from jose import jwt, JWTError
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.oauth import oauth
from app.core.security import create_access_token, get_password_hash
from app.models.user import User
from app.models.session import Session as CandidateSession
from app.schemas.auth import OAuthExchangeRequest, TokenResponse, UserResponse

router = APIRouter(prefix="/auth", tags=["OAuth (Google login)"])

EXCHANGE_CODE_SECONDS = 60  # the one-time code is valid for 60 seconds


# ---------------- helper functions ----------------

def _frontend_redirect(**params) -> RedirectResponse:
    """Send the browser back to the React app, e.g. /auth/callback?code=..."""
    return RedirectResponse(f"{settings.FRONTEND_URL}/auth/callback?{urlencode(params)}")


def _get_or_create_user(db: Session, email: str, name: str | None) -> User:
    """Find the user by email; create a new one if this is their first Google login."""
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if user:
        if not user.full_name and name:
            user.full_name = name
            db.commit()
        return user

    # Google users get a random password nobody knows.
    # They can set a real password later using "Forgot password".
    user = User(
        email=email,
        full_name=name,
        hashed_password=get_password_hash(secrets.token_urlsafe(32)),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _ensure_active_session(db: Session, user: User) -> None:
    """Every user needs one active preparation session (same as normal login)."""
    session = db.query(CandidateSession).filter(
        CandidateSession.user_id == user.id,
        CandidateSession.status == "active",
    ).first()
    if not session:
        db.add(CandidateSession(user_id=user.id, session_token=str(uuid.uuid4())))
        db.commit()


def _create_exchange_code(user_id: int) -> str:
    """A short-lived signed code the frontend swaps for the real login token."""
    payload = {
        "sub": str(user_id),
        "typ": "oauth_exchange",
        "exp": datetime.utcnow() + timedelta(seconds=EXCHANGE_CODE_SECONDS),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


# ---------------- routes ----------------

@router.get("/google/login")
async def google_login(request: Request):
    """Step 1: send the user to Google's sign-in page."""
    if not settings.GOOGLE_CLIENT_ID or not settings.GOOGLE_CLIENT_SECRET:
        raise HTTPException(status_code=503, detail="Google login is not configured on the server.")
    return await oauth.google.authorize_redirect(
        request,
        settings.GOOGLE_REDIRECT_URI,
        prompt="select_account",  # always show the account chooser
    )


@router.get("/google/callback")
async def google_callback(request: Request, db: Session = Depends(get_db)):
    """Step 2: Google sends the user back here after they sign in."""
    if request.query_params.get("error"):  # user pressed Cancel on Google
        return _frontend_redirect(error="cancelled")

    try:
        token = await oauth.google.authorize_access_token(request)
    except OAuthError:
        return _frontend_redirect(error="google_failed")

    info = token.get("userinfo") or {}
    email = (info.get("email") or "").strip().lower()
    if not email or not info.get("email_verified"):
        return _frontend_redirect(error="email_not_verified")

    user = _get_or_create_user(db, email, info.get("name"))
    _ensure_active_session(db, user)
    return _frontend_redirect(code=_create_exchange_code(user.id))


@router.post("/oauth/exchange", response_model=TokenResponse)
def oauth_exchange(payload: OAuthExchangeRequest, db: Session = Depends(get_db)):
    """Step 3: the React app swaps the one-time code for the normal login token."""
    try:
        data = jwt.decode(payload.code, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        if data.get("typ") != "oauth_exchange":
            raise JWTError("wrong token type")
        user_id = int(data["sub"])
    except (JWTError, KeyError, ValueError):
        raise HTTPException(status_code=400, detail="Sign-in link expired. Please try again.")

    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=400, detail="Account not found.")

    return TokenResponse(
        access_token=create_access_token(subject=user.id),
        user=UserResponse.model_validate(user),
    )