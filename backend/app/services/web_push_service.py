import json
import threading
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from backend.app.core.config import settings
from backend.app.core.pg_store import SupabasePgStore

try:
    from pywebpush import WebPushException, webpush
except ImportError:
    webpush = None
    WebPushException = Exception

try:
    import psycopg
    from psycopg.rows import dict_row
except ImportError:
    psycopg = None
    dict_row = None

_GONE = (404, 410)


class WebPushService:
    MEMORY: Dict[str, Dict[str, Dict[str, Any]]] = {}
    _lock = threading.RLock()

    @classmethod
    def enabled(cls) -> bool:
        return bool(webpush is not None and settings.VAPID_PUBLIC_KEY.strip() and settings.VAPID_PRIVATE_KEY.strip())

    @classmethod
    def public_key(cls) -> Optional[str]:
        return settings.VAPID_PUBLIC_KEY.strip() if cls.enabled() else None

    @classmethod
    def _dsn(cls) -> Optional[str]:
        return SupabasePgStore.dsn() if psycopg is not None else None

    @classmethod
    def subscribe(cls, phone: str, endpoint: str, p256dh: str, auth: str, user_agent: str = "") -> Dict[str, Any]:
        record = {
            "endpoint": endpoint,
            "p256dh": p256dh,
            "auth": auth,
            "user_agent": user_agent[:255],
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        dsn = cls._dsn()
        if dsn:
            with psycopg.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    uid = SupabasePgStore._ensure_user_id(cur, phone)
                    cur.execute(
                        """
                        INSERT INTO web_push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
                        VALUES (%s::uuid, %s, %s, %s, %s)
                        ON CONFLICT (endpoint) DO UPDATE SET
                            user_id = EXCLUDED.user_id,
                            p256dh = EXCLUDED.p256dh,
                            auth = EXCLUDED.auth,
                            user_agent = EXCLUDED.user_agent,
                            last_used_at = CURRENT_TIMESTAMP;
                        """,
                        (uid, endpoint, p256dh, auth, record["user_agent"]),
                    )
            return record
        with cls._lock:
            for subs in cls.MEMORY.values():
                subs.pop(endpoint, None)
            cls.MEMORY.setdefault(phone, {})[endpoint] = record
        return record

    @classmethod
    def unsubscribe(cls, phone: str, endpoint: str) -> bool:
        dsn = cls._dsn()
        if dsn:
            with psycopg.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        DELETE FROM web_push_subscriptions w USING users u
                        WHERE u.id = w.user_id AND u.phone = %s AND w.endpoint = %s
                        RETURNING 1;
                        """,
                        (phone, endpoint),
                    )
                    return cur.fetchone() is not None
        with cls._lock:
            return cls.MEMORY.get(phone, {}).pop(endpoint, None) is not None

    @classmethod
    def subscriptions(cls, phone: str) -> List[Dict[str, Any]]:
        dsn = cls._dsn()
        if dsn:
            try:
                with psycopg.connect(dsn, row_factory=dict_row) as conn:
                    with conn.cursor() as cur:
                        cur.execute(
                            """
                            SELECT w.endpoint, w.p256dh, w.auth FROM web_push_subscriptions w
                            JOIN users u ON u.id = w.user_id WHERE u.phone = %s;
                            """,
                            (phone,),
                        )
                        return list(cur.fetchall())
            except Exception:
                return []
        with cls._lock:
            return [dict(s) for s in cls.MEMORY.get(phone, {}).values()]

    @classmethod
    def _drop_endpoint(cls, endpoint: str) -> None:
        dsn = cls._dsn()
        if dsn:
            try:
                with psycopg.connect(dsn, autocommit=True) as conn:
                    with conn.cursor() as cur:
                        cur.execute("DELETE FROM web_push_subscriptions WHERE endpoint = %s;", (endpoint,))
            except Exception:
                pass
            return
        with cls._lock:
            for subs in cls.MEMORY.values():
                subs.pop(endpoint, None)

    @classmethod
    def _send_one(cls, sub: Dict[str, Any], data: str) -> Optional[int]:
        try:
            webpush(
                subscription_info={"endpoint": sub["endpoint"], "keys": {"p256dh": sub["p256dh"], "auth": sub["auth"]}},
                data=data,
                vapid_private_key=settings.VAPID_PRIVATE_KEY.strip(),
                vapid_claims={"sub": settings.VAPID_SUBJECT},
                ttl=3600,
                headers={"Urgency": "high"},
                timeout=10,
            )
            return None
        except WebPushException as exc:
            response = getattr(exc, "response", None)
            return getattr(response, "status_code", None) or 0
        except Exception:
            return 0

    @classmethod
    def send(cls, phones: List[str], payload: Dict[str, Any]) -> List[Dict[str, Any]]:
        deliveries: List[Dict[str, Any]] = []
        if not phones:
            return deliveries
        enabled = cls.enabled()
        data = json.dumps(payload, ensure_ascii=False)
        now_iso = datetime.now(timezone.utc).isoformat()
        for phone in phones:
            for sub in cls.subscriptions(phone):
                base = {"guardian_phone": phone, "channel": "WEB_PUSH", "fcm_message_id": None, "delivered_at": None}
                if not enabled:
                    deliveries.append(dict(base, delivery_status="PENDING", note="Web Push chưa được cấu hình khoá VAPID"))
                    continue
                error = cls._send_one(sub, data)
                if error is None:
                    deliveries.append(dict(base, delivery_status="SENT", delivered_at=now_iso, note="Đã gửi thông báo tới trình duyệt"))
                    continue
                if error in _GONE:
                    cls._drop_endpoint(sub["endpoint"])
                    deliveries.append(dict(base, delivery_status="FAILED", note="Trình duyệt đã huỷ đăng ký nhận thông báo"))
                else:
                    deliveries.append(dict(base, delivery_status="FAILED", note=f"Gửi Web Push lỗi ({error})"))
        return deliveries
