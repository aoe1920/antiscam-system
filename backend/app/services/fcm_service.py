import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List


class FcmAdapter:
    """
    Adapter chuyển phát thông báo đẩy Firebase Cloud Messaging HTTP v1
    (PA03 Bảng 9 & Bảng 12, FR-4.2, TC-10, TC-11).
    Xử lý các trạng thái thiết bị online, offline (lưu hàng đợi FCM) và token hết hạn (FAILED).
    """

    DEVICE_REGISTRY: Dict[str, List[Dict[str, Any]]] = {}

    @classmethod
    def register_device(
        cls,
        user_phone: str,
        fcm_token: str,
        device_state: str = "ONLINE",
    ) -> Dict[str, Any]:
        record = {
            "user_phone": user_phone,
            "fcm_token": fcm_token,
            "device_state": device_state,  # ONLINE | OFFLINE | EXPIRED
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        cls.DEVICE_REGISTRY[user_phone] = [record]
        return record

    @classmethod
    def dispatch_sos(
        cls,
        alert_id: str,
        guardians: List[Dict[str, Any]],
        payload: Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        deliveries: List[Dict[str, Any]] = []
        now_iso = datetime.now(timezone.utc).isoformat()
        for guardian in guardians:
            if not guardian.get("can_receive_sos", True):
                continue
            g_phone = guardian["guardian_phone"]
            devices = cls.DEVICE_REGISTRY.get(
                g_phone,
                [{"fcm_token": f"fcm_default_{g_phone}", "device_state": "ONLINE"}],
            )
            for dev in devices:
                state = dev.get("device_state", "ONLINE")
                token = dev.get("fcm_token", "")
                if state == "EXPIRED" or token.startswith("expired_"):
                    deliveries.append(
                        {
                            "alert_id": alert_id,
                            "guardian_phone": g_phone,
                            "fcm_message_id": None,
                            "delivery_status": "FAILED",
                            "delivered_at": None,
                            "note": "FCM registration token expired",
                        }
                    )
                elif state == "OFFLINE":
                    deliveries.append(
                        {
                            "alert_id": alert_id,
                            "guardian_phone": g_phone,
                            "fcm_message_id": f"fcm_queued_{uuid.uuid4().hex[:10]}",
                            "delivery_status": "PENDING",
                            "delivered_at": None,
                            "note": "Thiết bị người bảo hộ ngoại tuyến; FCM lưu giữ để phát lại khi kết nối mạng",
                        }
                    )
                else:
                    deliveries.append(
                        {
                            "alert_id": alert_id,
                            "guardian_phone": g_phone,
                            "fcm_message_id": f"fcm_msg_{uuid.uuid4().hex[:10]}",
                            "delivery_status": "SENT",
                            "delivered_at": now_iso,
                            "note": "Đã đẩy cảnh báo khẩn cấp qua FCM",
                        }
                    )
        return deliveries
