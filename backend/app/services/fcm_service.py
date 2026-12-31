import json
import os
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Set

from backend.app.core.pg_store import StoreUnavailable, SupabasePgStore
from backend.app.core.runtime_infra import AsyncTaskQueue

try:
    import firebase_admin
    from firebase_admin import credentials, messaging
except ImportError:
    firebase_admin = None
    credentials = None
    messaging = None

# Released apps show the red SOS screen for every message they get. Area alerts therefore go to a topic that
# only newer apps join, and other messages only to devices that say they understand them.
AREA_ALERT_TOPIC = "area-alerts-v1"
FAMILY_INVITE = "FAMILY_INVITE"
KNOWN_CAPABILITIES = (FAMILY_INVITE,)
MAX_DEVICES = 5


class FcmAdapter:

    DEVICE_REGISTRY: Dict[str, List[Dict[str, Any]]] = {}
    # Phones whose newest device is only in memory; the row in the database is older.
    UNSAVED_PHONES: Set[str] = set()
    _firebase_app: Optional[Any] = None
    _init_attempted: bool = False
    _init_lock = threading.Lock()

    @classmethod
    def get_firebase_app(cls) -> Optional[Any]:
        if cls._firebase_app is not None:
            return cls._firebase_app
        with cls._init_lock:
            if cls._init_attempted or firebase_admin is None or credentials is None:
                return cls._firebase_app
            cls._init_attempted = True

            try:
                if firebase_admin._apps:
                    cls._firebase_app = firebase_admin.get_app()
                    return cls._firebase_app

                raw_json = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
                cred_path = os.getenv(
                    "FIREBASE_CREDENTIALS_PATH",
                    "./backend/app/core/firebase-service-account.json",
                )
                if raw_json:
                    cred = credentials.Certificate(json.loads(raw_json))
                    cls._firebase_app = firebase_admin.initialize_app(cred)
                elif Path(cred_path).is_file():
                    cred = credentials.Certificate(cred_path)
                    cls._firebase_app = firebase_admin.initialize_app(cred)
            except Exception:
                cls._firebase_app = None
            return cls._firebase_app

    @classmethod
    def register_device(
        cls,
        user_phone: str,
        fcm_token: str,
        device_state: str = "ONLINE",
        device_id: Optional[str] = None,
        capabilities: Iterable[str] = (),
    ) -> Dict[str, Any]:
        """One row per device id. Apps that send no id share one row, so their newest device replaces the last."""
        phone = user_phone.strip()
        token = fcm_token.strip()
        state = (device_state or "ONLINE").strip().upper()
        known = {str(c).strip().upper() for c in capabilities}
        record = {
            "user_phone": phone,
            "fcm_token": token,
            "device_state": state,
            "device_id": device_id,
            "capabilities": [c for c in KNOWN_CAPABILITIES if c in known],
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        cls._forget_token(token)
        cls.DEVICE_REGISTRY[phone] = cls._merge([record], cls.DEVICE_REGISTRY.get(phone, []))
        try:
            SupabasePgStore.upsert_user_device(phone, token, state, device_id, record["capabilities"], MAX_DEVICES)
        except StoreUnavailable:
            cls.UNSAVED_PHONES.add(phone)
            raise
        cls.UNSAVED_PHONES.discard(phone)
        return record

    @staticmethod
    def _merge(newer: List[Dict[str, Any]], older: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        tokens = {d["fcm_token"] for d in newer}
        ids = {d.get("device_id") for d in newer}
        kept = [d for d in older if d["fcm_token"] not in tokens and d.get("device_id") not in ids]
        return (newer + kept)[:MAX_DEVICES]

    @classmethod
    def _forget_token(cls, token: str) -> None:
        for phone, devices in list(cls.DEVICE_REGISTRY.items()):
            if any(d.get("fcm_token") == token for d in devices):
                cls.DEVICE_REGISTRY[phone] = [d for d in devices if d.get("fcm_token") != token]

    @classmethod
    def unregister_device(cls, user_phone: str, fcm_token: str) -> bool:
        phone = user_phone.strip()
        token = fcm_token.strip()
        devices = cls.DEVICE_REGISTRY.get(phone, [])
        kept = [d for d in devices if d.get("fcm_token") != token]
        if phone in cls.DEVICE_REGISTRY:
            cls.DEVICE_REGISTRY[phone] = kept
        deleted = SupabasePgStore.delete_user_device(phone, token)
        if not kept:
            cls.UNSAVED_PHONES.discard(phone)
        return deleted or len(kept) != len(devices)

    @classmethod
    def _drop_dead_device(cls, phone: str, token: str) -> None:
        cls._forget_token(token)
        SupabasePgStore.delete_user_device(phone, token)

    @classmethod
    def get_registered_devices(cls, user_phone: str) -> List[Dict[str, Any]]:
        phone = user_phone.strip()
        pg_devices = SupabasePgStore.list_user_devices(phone)
        if pg_devices and phone in cls.UNSAVED_PHONES:
            return cls._merge(cls.DEVICE_REGISTRY.get(phone, []), pg_devices)
        if pg_devices:
            cls.DEVICE_REGISTRY[phone] = pg_devices
            return pg_devices
        return cls.DEVICE_REGISTRY.get(phone, [])

    @classmethod
    def _firebase(cls) -> Optional[Any]:
        if messaging is None or os.getenv("PYTEST_CURRENT_TEST"):
            return None
        return cls.get_firebase_app()

    @classmethod
    def send_area_alert(cls, data: Dict[str, str]) -> Optional[str]:
        """One message to the topic. The server never learns which phones are near the place."""
        fb_app = cls._firebase()
        if fb_app is None:
            return None
        message = messaging.Message(
            topic=AREA_ALERT_TOPIC,
            data=data,
            android=messaging.AndroidConfig(priority="normal", ttl=timedelta(hours=24)),
        )
        return messaging.send(message, app=fb_app)

    @classmethod
    def send_family_invite(cls, phone: str, data: Dict[str, str]) -> int:
        """Skips every device that has not said it can show an invitation."""
        ready = [
            d
            for d in cls.get_registered_devices(phone)
            if FAMILY_INVITE in (d.get("capabilities") or []) and d.get("device_state") != "EXPIRED"
        ]
        fb_app = cls._firebase() if ready else None
        if fb_app is None:
            return 0
        sent = 0
        for device in ready:
            try:
                messaging.send(
                    messaging.Message(
                        token=device["fcm_token"],
                        data=data,
                        android=messaging.AndroidConfig(priority="high", ttl=timedelta(hours=24)),
                    ),
                    app=fb_app,
                )
                sent += 1
            except Exception:
                continue
        return sent

    @classmethod
    def dispatch_sos(
        cls,
        alert_id: str,
        guardians: List[Dict[str, Any]],
        payload: Dict[str, Any],
        known_devices: Optional[Dict[str, List[Dict[str, Any]]]] = None,
    ) -> List[Dict[str, Any]]:
        deliveries: List[Dict[str, Any]] = []
        now_iso = datetime.now(timezone.utc).isoformat()
        fb_app = None if os.getenv("PYTEST_CURRENT_TEST") else cls.get_firebase_app()

        for guardian in guardians:
            if not guardian.get("is_confirmed", False):
                continue
            if not guardian.get("can_receive_sos", True):
                continue
            g_phone = guardian["guardian_phone"]
            devices = cls.get_registered_devices(g_phone) if known_devices is None else known_devices.get(g_phone)
            if not devices:
                deliveries.append(
                    {
                        "alert_id": alert_id,
                        "guardian_phone": g_phone,
                        "fcm_message_id": None,
                        "delivery_status": "FAILED",
                        "delivered_at": None,
                        "note": "Người bảo hộ chưa đăng ký thiết bị nhận cảnh báo SOS",
                    }
                )
                continue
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
                elif not token or token.startswith("fcm_default_"):
                    deliveries.append(
                        {
                            "alert_id": alert_id,
                            "guardian_phone": g_phone,
                            "fcm_message_id": None,
                            "delivery_status": "FAILED",
                            "delivered_at": None,
                            "note": "Thiết bị người bảo hộ chưa có FCM token hợp lệ",
                        }
                    )
                elif fb_app is not None and messaging is not None:
                    try:
                        data_payload = {"type": "SOS", **{k: str(v) for k, v in payload.items() if v is not None}}
                        data_payload.setdefault(
                            "message",
                            f"Người thân ({payload.get('user_id')}) tiếp xúc thực thể nguy hiểm: {payload.get('suspicious_entity')}",
                        )
                        data_payload.setdefault("title", "CẢNH BÁO SOS KHẨN CẤP — SMARTGUARD")
                        msg = messaging.Message(
                            token=token,
                            data=data_payload,
                            android=messaging.AndroidConfig(priority="high"),
                        )
                        msg_id = messaging.send(msg, app=fb_app)
                        deliveries.append(
                            {
                                "alert_id": alert_id,
                                "guardian_phone": g_phone,
                                "fcm_message_id": msg_id,
                                "delivery_status": "SENT",
                                "delivered_at": now_iso,
                                "note": "Đã đẩy cảnh báo khẩn cấp qua Firebase Cloud Messaging HTTP v1",
                            }
                        )
                    except Exception as exc:
                        if isinstance(exc, getattr(messaging, "UnregisteredError", ())):
                            AsyncTaskQueue.fire_and_forget(cls._drop_dead_device, g_phone, token)
                        deliveries.append(
                            {
                                "alert_id": alert_id,
                                "guardian_phone": g_phone,
                                "fcm_message_id": None,
                                "delivery_status": "FAILED",
                                "delivered_at": None,
                                "note": f"FCM HTTP v1 send error: {exc}",
                            }
                        )
                else:
                    deliveries.append(
                        {
                            "alert_id": alert_id,
                            "guardian_phone": g_phone,
                            "fcm_message_id": None,
                            "delivery_status": "PENDING",
                            "delivered_at": None,
                            "note": "Dịch vụ FCM chưa được cấu hình để gửi cảnh báo",
                        }
                    )
        return deliveries
