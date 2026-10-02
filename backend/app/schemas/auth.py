# from pydantic import BaseModel, EmailStr
from typing import Optional
from pydantic import BaseModel, EmailStr, Field

class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8)

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    full_name: Optional[str] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: int
    email: str
    full_name: Optional[str] = None

    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class ForgotPasswordRequest(BaseModel):
    email: EmailStr

# class ResetPasswordRequest(BaseModel):
#     token: str
#     new_password: str

class MessageResponse(BaseModel):
    message: str


class OAuthExchangeRequest(BaseModel):
    code: str