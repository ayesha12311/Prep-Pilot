from fastapi import APIRouter
from app.api.v1.auth import router as auth_router
from app.api.v1.oauth import router as oauth_router
from app.api.v1.profile import router as profile_router
from app.api.v1.resume import router as resume_router
from app.api.v1.aptitude import router as aptitude_router
from app.api.v1.aptitude_practice import router as aptitude_practice_router
from app.api.v1.interview import router as interview_router
from app.api.v1.dashboard import router as dashboard_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(oauth_router)
api_router.include_router(profile_router)
api_router.include_router(resume_router)
api_router.include_router(aptitude_router)
api_router.include_router(aptitude_practice_router)
api_router.include_router(interview_router)
api_router.include_router(dashboard_router)

