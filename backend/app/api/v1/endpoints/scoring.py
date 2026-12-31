from fastapi import APIRouter

from backend.app.services.scoring_service import ScoringService

router = APIRouter(prefix="/scoring", tags=["Scoring"])


@router.get("/config", summary="Trọng số và ngưỡng đang dùng để chấm điểm")
def get_scoring_config():
    return {
        "success": True,
        "data": ScoringService.public_config(),
        "message": "Lấy trọng số và ngưỡng chấm điểm thành công",
    }
