import secrets
import time
import hashlib
from datetime import datetime, timedelta
from typing import Optional, Any
from jose import jwt
import bcrypt
from app.core.config import settings

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a raw password against its bcrypt hash (max 72 bytes)."""
    pwd_bytes = plain_password.encode('utf-8')[:72]
    hash_bytes = hashed_password.encode('utf-8')
    try:
        return bcrypt.checkpw(pwd_bytes, hash_bytes)
    except Exception:
        return False

def get_password_hash(password: str) -> str:
    """Hashes a password using bcrypt (max 72 bytes)."""
    pwd_bytes = password.encode('utf-8')[:72]
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(pwd_bytes, salt).decode('utf-8')

def create_access_token(subject: str | Any, expires_delta: Optional[timedelta] = None) -> str:
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    # iat lets us reject tokens issued before a password change; typ separates access tokens from OAuth exchange codes
    to_encode = {"exp": expire, "sub": str(subject), "iat": int(time.time()), "typ": "access"}
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt


def generate_reset_token() -> str:
    """Generates a high-entropy, URL-safe raw token to email/show to the user."""
    return secrets.token_urlsafe(32)


def hash_reset_token(token: str) -> str:
    """Hashes the raw token before storing it, so a DB leak doesn't expose usable tokens."""
    return hashlib.sha256(token.encode('utf-8')).hexdigest()

