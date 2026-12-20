from fastapi import APIRouter, Depends
from app.api.deps import get_current_user
from app.api.v1.auth import router as auth_router
from app.api.v1.oauth import router as oauth_router
from app.api.v1.profile import router as profile_router
from app.api.v1.resume import router as resume_router
from app.api.v1.aptitude import router as aptitude_router
from app.api.v1.aptitude_practice import router as aptitude_practice_router
from app.api.v1.interview import router as interview_router
from app.api.v1.human_slots import router as human_slots_router
from app.api.v1.human_booking import router as human_booking_router
from app.api.v1.human_room import router as human_room_router
from app.api.v1.human_feedback import router as human_feedback_router
from app.api.v1.human_report import router as human_report_router
from app.api.v1.dashboard import router as dashboard_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(oauth_router)
api_router.include_router(profile_router, dependencies=[Depends(get_current_user)])
api_router.include_router(resume_router, dependencies=[Depends(get_current_user)])
api_router.include_router(aptitude_router, dependencies=[Depends(get_current_user)])
api_router.include_router(aptitude_practice_router, dependencies=[Depends(get_current_user)])
api_router.include_router(interview_router, dependencies=[Depends(get_current_user)])
# Module 4 candidate-only routers enforce candidate JWT immediately
api_router.include_router(human_booking_router, dependencies=[Depends(get_current_user)])
api_router.include_router(human_report_router, dependencies=[Depends(get_current_user)])
# Module 4 interviewer/room routers rely on get_current_interviewer() stub in Phase 1
api_router.include_router(human_slots_router)
api_router.include_router(human_room_router)
api_router.include_router(human_feedback_router)
api_router.include_router(dashboard_router, dependencies=[Depends(get_current_user)])

