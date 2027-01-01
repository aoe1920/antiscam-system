from typing import Optional

from fastapi import APIRouter, Header, Response

from backend.app.services.offline_list_service import OfflineListService

router = APIRouter(prefix="/verify", tags=["Verification"])


@router.get("/offline-list", summary="Danh sách SĐT, STK đã duyệt ở dạng băm để tra ngay trên máy khi mất mạng")
def get_offline_list(response: Response, if_none_match: Optional[str] = Header(None)):
    payload = OfflineListService.current()
    etag = f'"{payload["version"]}"'
    headers = {"ETag": etag, "Cache-Control": "no-cache"}
    asked = [tag.strip().removeprefix("W/") for tag in (if_none_match or "").split(",")]
    if etag in asked or "*" in asked:
        return Response(status_code=304, headers=headers)
    response.headers.update(headers)
    return {"success": True, "data": payload, "message": "Lấy danh sách tra cứu khi mất mạng thành công"}
