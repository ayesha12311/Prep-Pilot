from datetime import datetime, timedelta
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    generate_reset_token,
    hash_reset_token,
)
from app.api.deps import get_current_user, get_active_session
from app.models.user import User
from app.models.session import Session as CandidateSession
from app.models.password_reset_token import PasswordResetToken
from app.schemas.auth import (
    UserCreate,
    UserLogin,
    TokenResponse,
    MeResponse,
    UserResponse,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    MessageResponse,
)
from app.services.email_service import send_reset_email

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse)
def register(user_in: UserCreate, db: Session = Depends(get_db)):
    db_user = db.query(User).filter(User.email == user_in.email).first()
    if db_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email address is already registered."
        )

    hashed_pwd = get_password_hash(user_in.password)
    new_user = User(
        email=user_in.email,
        hashed_password=hashed_pwd,
        full_name=user_in.full_name
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    session_token = str(uuid.uuid4())
    new_session = CandidateSession(user_id=new_user.id, session_token=session_token)
    db.add(new_session)
    db.commit()

    token = create_access_token(subject=new_user.id)
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(new_user),
        session_id=new_session.id,
    )


@router.post("/login", response_model=TokenResponse)
def login(credentials: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == credentials.email).first()
    if not user or not verify_password(credentials.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password."
        )

    active_session = db.query(CandidateSession).filter(
        CandidateSession.user_id == user.id,
        CandidateSession.status == "active"
    ).order_by(CandidateSession.id.desc()).first()
    if not active_session:
        session_token = str(uuid.uuid4())
        active_session = CandidateSession(user_id=user.id, session_token=session_token)
        db.add(active_session)
        db.commit()
        db.refresh(active_session)

    token = create_access_token(subject=user.id)
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
        session_id=active_session.id,
    )


@router.get("/me", response_model=MeResponse)
def me(user: User = Depends(get_current_user), session: CandidateSession = Depends(get_active_session)):
    return MeResponse(user=UserResponse.model_validate(user), session_id=session.id)


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()
    generic_message = MessageResponse(message="If that email is registered, a reset link has been sent.")

    if not user:
        return generic_message

    # Cancel any older unused links for this user
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.used == False
    ).update({"used": True})

    raw_token = generate_reset_token()
    token_hash = hash_reset_token(raw_token)
    expires_at = datetime.utcnow() + timedelta(minutes=settings.RESET_TOKEN_EXPIRE_MINUTES)

    reset_row = PasswordResetToken(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=expires_at,
    )
    db.add(reset_row)
    db.commit()

    reset_link = f"{settings.FRONTEND_URL}/reset-password?token={raw_token}"
    send_reset_email(user.email, reset_link)

    return generic_message


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_hash = hash_reset_token(payload.token)
    reset_row = db.query(PasswordResetToken).filter(
        PasswordResetToken.token_hash == token_hash,
        PasswordResetToken.used == False,
    ).first()

    if not reset_row or reset_row.expires_at < datetime.utcnow():
        raise HTTPException(status_code=400, detail="Invalid or expired reset link.")

    user = db.query(User).filter(User.id == reset_row.user_id).first()
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired reset link.")

    user.hashed_password = get_password_hash(payload.new_password)
    user.password_changed_at = datetime.utcnow()  # invalidates all older tokens
    reset_row.used = True
    db.commit()

    return MessageResponse(message="Password has been reset successfully. You can now log in.")

