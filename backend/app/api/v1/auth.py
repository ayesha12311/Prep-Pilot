from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import verify_password, get_password_hash, create_access_token
from app.models.user import User
from app.models.session import Session as CandidateSession
from app.schemas.auth import UserCreate, UserLogin, TokenResponse, UserResponse
import uuid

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

    # Create session
    session_token = str(uuid.uuid4())
    new_session = CandidateSession(user_id=new_user.id, session_token=session_token)
    db.add(new_session)
    db.commit()

    token = create_access_token(subject=new_user.id)
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(new_user)
    )

@router.post("/login", response_model=TokenResponse)
def login(credentials: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == credentials.email).first()
    if not user or not verify_password(credentials.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password."
        )

    # Ensure active session exists
    active_session = db.query(CandidateSession).filter(CandidateSession.user_id == user.id, CandidateSession.status == "active").first()
    if not active_session:
        session_token = str(uuid.uuid4())
        active_session = CandidateSession(user_id=user.id, session_token=session_token)
        db.add(active_session)
        db.commit()

    token = create_access_token(subject=user.id)
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user)
    )
