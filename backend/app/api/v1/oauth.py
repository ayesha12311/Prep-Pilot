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

from app.api.deps import get_active_session
from app.core.config import settings
from app.core.database import get_db
from app.core.oauth import oauth
from app.core.security import create_access_token, get_password_hash
from app.models.user import User
from app.models.session import Session as CandidateSession
from app.schemas.auth import OAuthExchangeRequest, TokenResponse, UserResponse

router = APIRouter(prefix="/auth", tags=["OAuth (Google / GitHub / Microsoft login)"])

EXCHANGE_CODE_SECONDS = 60  # the one-time code is valid for 60 seconds

# Tenant ID Microsoft uses for personal accounts (outlook.com, hotmail.com, ...)
MICROSOFT_CONSUMER_TENANT = "9188040d-6c67-4c5b-b112-36a304b66dad"


# ---------------- helper functions ----------------

def _frontend_redirect(**params) -> RedirectResponse:
    """Send the browser back to the React app, e.g. /auth/callback?code=..."""
    return RedirectResponse(f"{settings.FRONTEND_URL}/auth/callback?{urlencode(params)}")


def _get_or_create_user(db: Session, email: str, name: str | None) -> User:
    """Find the user by email; create a new one if this is their first Google/GitHub/Microsoft login."""
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if user:
        if not user.full_name and name:
            user.full_name = name
            db.commit()
        return user

    # OAuth users get a random password nobody knows.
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


def _github_primary_email(emails: list) -> str:
    """Pick the user's verified email from GitHub's /user/emails list (primary first)."""
    verified = [e for e in emails if isinstance(e, dict) and e.get("verified") and e.get("email")]
    verified.sort(key=lambda e: not e.get("primary"))
    return verified[0]["email"].strip().lower() if verified else ""


def _microsoft_issuer_ok(claims, issuer) -> bool:
    """Microsoft's "common" endpoint issues tokens per tenant, so check the issuer against the token's own tenant."""
    tid = claims.get("tid")
    return bool(tid) and issuer == f"https://login.microsoftonline.com/{tid}/v2.0"


def _microsoft_email(claims) -> str:
    """Pick a trustworthy email from Microsoft's ID token claims.

    - Personal accounts: Microsoft verifies the account email.
    - Work/school accounts: the "email" claim can be edited by the user/admin, so it is
      only trusted when Microsoft marks the domain as verified (xms_edov). Otherwise we use
      preferred_username (the sign-in name), whose domain the organisation has verified.
    """
    email = (claims.get("email") or "").strip().lower()
    username = (claims.get("preferred_username") or "").strip().lower()
    if "@" not in username or "#ext#" in username:  # guest accounts have a fake sign-in name
        username = ""

    if claims.get("tid") == MICROSOFT_CONSUMER_TENANT:
        return email or username
    if email and claims.get("xms_edov") in (True, 1, "1", "true"):
        return email
    return username


def _finish_oauth_login(db: Session, email: str, name: str | None) -> RedirectResponse:
    """Same ending as Google login: find/create the user, then hand the React app a one-time code."""
    user = _get_or_create_user(db, email, name)
    _ensure_active_session(db, user)
    return _frontend_redirect(code=_create_exchange_code(user.id))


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


@router.get("/github/login")
async def github_login(request: Request):
    """Step 1: send the user to GitHub's sign-in page."""
    if not settings.GITHUB_CLIENT_ID or not settings.GITHUB_CLIENT_SECRET:
        raise HTTPException(status_code=503, detail="GitHub login is not configured on the server.")
    return await oauth.github.authorize_redirect(request, settings.GITHUB_REDIRECT_URI)


@router.get("/github/callback")
async def github_callback(request: Request, db: Session = Depends(get_db)):
    """Step 2: GitHub sends the user back here after they sign in."""
    if request.query_params.get("error"):  # user pressed Cancel on GitHub
        return _frontend_redirect(error="cancelled")

    try:
        token = await oauth.github.authorize_access_token(request)
        profile_res = await oauth.github.get("user", token=token)
        emails_res = await oauth.github.get("user/emails", token=token)
        profile_res.raise_for_status()
        emails_res.raise_for_status()
        profile = profile_res.json()
        emails = emails_res.json()
    except Exception:  # OAuthError, network errors, bad API responses
        return _frontend_redirect(error="github_failed")

    # /user only shows the public email (often empty), so always use the verified list from /user/emails
    email = _github_primary_email(emails if isinstance(emails, list) else [])
    if not email:
        return _frontend_redirect(error="github_email_missing")

    return _finish_oauth_login(db, email, profile.get("name") or profile.get("login"))


@router.get("/microsoft/login")
async def microsoft_login(request: Request):
    """Step 1: send the user to Microsoft's sign-in page."""
    if not settings.MICROSOFT_CLIENT_ID or not settings.MICROSOFT_CLIENT_SECRET:
        raise HTTPException(status_code=503, detail="Microsoft login is not configured on the server.")
    return await oauth.microsoft.authorize_redirect(
        request,
        settings.MICROSOFT_REDIRECT_URI,
        prompt="select_account",  # always show the account chooser
    )


@router.get("/microsoft/callback")
async def microsoft_callback(request: Request, db: Session = Depends(get_db)):
    """Step 2: Microsoft sends the user back here after they sign in."""
    if request.query_params.get("error"):  # user pressed Cancel on Microsoft
        return _frontend_redirect(error="cancelled")

    try:
        token = await oauth.microsoft.authorize_access_token(
            request,
            claims_options={"iss": {"essential": True, "validate": _microsoft_issuer_ok}},
        )
    except Exception:  # OAuthError, invalid ID token, network errors
        return _frontend_redirect(error="microsoft_failed")

    info = token.get("userinfo") or {}
    email = _microsoft_email(info)
    if not email:
        return _frontend_redirect(error="microsoft_email_missing")

    return _finish_oauth_login(db, email, info.get("name"))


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

    session = get_active_session(user, db)
    return TokenResponse(
        access_token=create_access_token(subject=user.id),
        user=UserResponse.model_validate(user),
        session_id=session.id,
    )