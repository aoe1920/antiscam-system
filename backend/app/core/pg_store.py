import json
import os
from typing import Any, Dict, List, Optional

from backend.app.core.config import settings

try:
    import psycopg
    from psycopg.rows import dict_row
except ImportError:
    psycopg = None
    dict_row = None


class SupabasePgStore:
    @classmethod
    def dsn(cls) -> Optional[str]:
        if psycopg is None or os.getenv("PYTEST_CURRENT_TEST"):
            return None
        raw = settings.DATABASE_URL
        if not raw:
            return None
        for prefix in ("postgresql+asyncpg://", "postgresql+psycopg://"):
            if raw.startswith(prefix):
                return "postgresql://" + raw[len(prefix) :]
        return raw

    @classmethod
    def is_enabled(cls) -> bool:
        return bool(cls.dsn())

    @classmethod
    def upsert_user(cls, user: Dict[str, Any]) -> None:
        dsn = cls.dsn()
        if not dsn:
            return
        try:
            with psycopg.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO users (full_name, phone, email, hashed_password, role, status)
                        VALUES (%s, %s, %s, %s, %s, %s)
                        ON CONFLICT (phone) DO UPDATE
                        SET full_name = EXCLUDED.full_name,
                            email = COALESCE(EXCLUDED.email, users.email),
                            hashed_password = EXCLUDED.hashed_password,
                            status = EXCLUDED.status,
                            role = EXCLUDED.role,
                            updated_at = CURRENT_TIMESTAMP;
                        """,
                        (
                            user["full_name"],
                            user["phone"],
                            user.get("email"),
                            user["hashed_password"],
                            user.get("role", "user"),
                            user.get("status", "active"),
                        ),
                    )
        except Exception:
            pass

    @classmethod
    def get_user_by_phone(cls, phone: str) -> Optional[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return None
        try:
            with psycopg.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT id::text AS user_id, full_name, phone, email, hashed_password, role, status, created_at::text FROM users WHERE phone = %s LIMIT 1;",
                        (phone,),
                    )
                    return cur.fetchone()
        except Exception:
            return None

    @classmethod
    def insert_report(cls, record: Dict[str, Any]) -> None:
        dsn = cls.dsn()
        if not dsn:
            return
        try:
            with psycopg.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    etype = record["entity_type"]
                    if etype not in ("bank_account", "phone_number", "domain", "social_profile"):
                        etype = "bank_account"
                    cur.execute(
                        """
                        INSERT INTO scam_reports (entity_type, entity_value, title, description, status, sync_status)
                        VALUES (%s, %s, %s, %s, 'PENDING', 'PENDING')
                        RETURNING id::text;
                        """,
                        (
                            etype,
                            record["entity_value"],
                            f"[{record['incident_type']}] {record['entity_value']}",
                            record["description"],
                        ),
                    )
                    row = cur.fetchone()
                    if row:
                        db_report_id = row[0]
                        ev_url = record.get("evidence_url") or "https://storage.smartguard.vn/evidence/receipt.png"
                        cur.execute(
                            """
                            INSERT INTO evidence_attachments (report_id, file_type, file_url)
                            VALUES (%s::uuid, 'BANK_TRANSFER_RECEIPT', %s)
                            RETURNING id::text;
                            """,
                            (db_report_id, ev_url),
                        )
                        att = cur.fetchone()
                        if record.get("evidence_phash"):
                            cur.execute(
                                """
                                INSERT INTO image_hashes (report_id, attachment_id, phash, image_url)
                                VALUES (%s::uuid, %s::uuid, %s, %s);
                                """,
                                (
                                    db_report_id,
                                    att[0] if att else None,
                                    record["evidence_phash"][:16],
                                    ev_url,
                                ),
                            )
        except Exception:
            pass

    @classmethod
    def insert_lookup_history(cls, entry: Dict[str, Any]) -> None:
        dsn = cls.dsn()
        if not dsn:
            return
        try:
            etype = entry["entity_type"]
            if etype not in ("bank_account", "phone_number", "domain", "social_profile", "vietqr", "image", "text"):
                etype = "text"
            channel = entry.get("channel", "API").upper()
            if channel not in ("WEB", "ANDROID", "API"):
                channel = "API"
            with psycopg.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO lookup_history (channel, entity_type, entity_value, credit_score, risk_level, penalty_breakdown, what_if_text)
                        VALUES (%s, %s, %s, %s, %s, %s::jsonb, %s);
                        """,
                        (
                            channel,
                            etype,
                            entry["entity_value"][:255],
                            float(entry["credit_score"]),
                            entry["risk_level"],
                            json.dumps(entry.get("penalty_breakdown") or {}),
                            entry.get("what_if_text") or "",
                        ),
                    )
        except Exception:
            pass

    @classmethod
    def insert_audit_log(cls, entry: Dict[str, Any]) -> None:
        dsn = cls.dsn()
        if not dsn:
            return
        try:
            import uuid
            try:
                target_uuid = str(uuid.UUID(str(entry["target_id"])))
            except ValueError:
                target_uuid = str(uuid.uuid5(uuid.NAMESPACE_DNS, str(entry["target_id"])))
            with psycopg.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO audit_logs (action, target_table, target_id, old_values, new_values)
                        VALUES (%s, %s, %s::uuid, %s::jsonb, %s::jsonb);
                        """,
                        (
                            entry["action"][:50],
                            entry["target_table"][:50],
                            target_uuid,
                            json.dumps(entry.get("old_values") or {}),
                            json.dumps(entry.get("new_values") or {}),
                        ),
                    )
        except Exception:
            pass

    @classmethod
    def find_malicious_domain(cls, domain: str) -> Optional[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return None
        try:
            with psycopg.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT threat_type, target_brand FROM malicious_domains WHERE domain = %s AND is_active LIMIT 1;",
                        (domain,),
                    )
                    return cur.fetchone()
        except Exception:
            return None

    @classmethod
    def fetch_approved_phashes(cls) -> List[str]:
        dsn = cls.dsn()
        if not dsn:
            return []
        try:
            with psycopg.connect(dsn) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT DISTINCT ih.phash
                        FROM image_hashes ih
                        JOIN scam_reports sr ON sr.id = ih.report_id
                        WHERE sr.status = 'APPROVED';
                        """
                    )
                    return [row[0].strip() for row in cur.fetchall()]
        except Exception:
            return []

    @classmethod
    def list_banks(cls, include_inactive: bool = False) -> List[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return []
        try:
            query = (
                "SELECT bin, code, short_name, name, account_no_regex, logo_url, is_napas_supported, is_active "
                "FROM banks "
            )
            if not include_inactive:
                query += "WHERE is_active = TRUE "
            query += "ORDER BY short_name ASC;"
            with psycopg.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(query)
                    return list(cur.fetchall())
        except Exception:
            return []

    @classmethod
    def find_bank_by_bin(cls, bank_bin: str) -> Optional[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn or not bank_bin:
            return None
        try:
            with psycopg.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT bin, code, short_name, name FROM banks WHERE bin = %s AND is_active = TRUE LIMIT 1;",
                        (bank_bin.strip(),),
                    )
                    return cur.fetchone()
        except Exception:
            return None

    @classmethod
    def upsert_bank(cls, record: Dict[str, Any]) -> None:
        dsn = cls.dsn()
        if not dsn:
            return
        try:
            with psycopg.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO banks (bin, code, short_name, name, account_no_regex, is_napas_supported, is_active)
                        VALUES (%s, %s, %s, %s, %s, %s, %s)
                        ON CONFLICT (bin) DO UPDATE SET
                            code = EXCLUDED.code,
                            short_name = EXCLUDED.short_name,
                            name = EXCLUDED.name,
                            account_no_regex = EXCLUDED.account_no_regex,
                            is_napas_supported = EXCLUDED.is_napas_supported,
                            is_active = EXCLUDED.is_active;
                        """,
                        (
                            record["bin"],
                            record["code"],
                            record["short_name"],
                            record["name"],
                            record.get("account_no_regex", r"^[0-9]{6,19}$"),
                            bool(record.get("is_napas_supported", True)),
                            bool(record.get("is_active", True)),
                        ),
                    )
        except Exception:
            pass

    @classmethod
    def _ensure_user_id(cls, cur: Any, phone: str) -> str:
        cleaned = phone.strip()[:20]
        cur.execute("SELECT id::text FROM users WHERE phone = %s LIMIT 1;", (cleaned,))
        found = cur.fetchone()
        if found:
            return found["id"] if isinstance(found, dict) else found[0]
        cur.execute(
            """
            INSERT INTO users (full_name, phone, hashed_password, role, status)
            VALUES (%s, %s, 'unclaimed_mobile_account', 'user', 'active')
            ON CONFLICT (phone) DO UPDATE SET updated_at = CURRENT_TIMESTAMP
            RETURNING id::text;
            """,
            (f"SmartGuard {cleaned[-4:]}", cleaned),
        )
        created = cur.fetchone()
        return created["id"] if isinstance(created, dict) else created[0]

    @classmethod
    def upsert_user_device(cls, user_phone: str, fcm_token: str, device_state: str = "ONLINE") -> None:
        dsn = cls.dsn()
        if not dsn:
            return
        state = (device_state or "ONLINE").strip().upper()[:50]
        is_active = state != "EXPIRED"
        token = fcm_token.strip()
        phone = user_phone.strip()[:20]
        try:
            with psycopg.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    uid = cls._ensure_user_id(cur, phone)
                    cur.execute(
                        "DELETE FROM user_devices WHERE user_id = %s::uuid AND fcm_token <> %s;",
                        (uid, token),
                    )
                    cur.execute(
                        """
                        INSERT INTO user_devices (user_id, device_uuid, fcm_token, device_model, os_name, is_active, last_active_at)
                        VALUES (%s::uuid, %s, %s, %s, 'android', %s, CURRENT_TIMESTAMP)
                        ON CONFLICT (fcm_token) DO UPDATE SET
                            user_id = EXCLUDED.user_id,
                            device_uuid = EXCLUDED.device_uuid,
                            device_model = EXCLUDED.device_model,
                            is_active = EXCLUDED.is_active,
                            last_active_at = CURRENT_TIMESTAMP;
                        """,
                        (uid, f"android_{phone}", token, state, is_active),
                    )
        except Exception:
            pass

    @classmethod
    def list_user_devices(cls, user_phone: str) -> List[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return []
        phone = user_phone.strip()[:20]
        try:
            with psycopg.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT ud.fcm_token,
                               COALESCE(ud.device_model, 'ONLINE') AS device_state,
                               ud.is_active,
                               COALESCE(ud.last_active_at, ud.created_at)::text AS updated_at
                        FROM user_devices ud
                        JOIN users u ON u.id = ud.user_id
                        WHERE u.phone = %s
                        ORDER BY ud.last_active_at DESC NULLS LAST, ud.created_at DESC;
                        """,
                        (phone,),
                    )
                    rows = cur.fetchall()
                    return [
                        {
                            "user_phone": phone,
                            "fcm_token": r["fcm_token"],
                            "device_state": "EXPIRED" if not r["is_active"] else r["device_state"],
                            "updated_at": r["updated_at"],
                        }
                        for r in rows
                    ]
        except Exception:
            return []

    @classmethod
    def list_family_guardians(cls, user_phone: str) -> List[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return []
        phone = user_phone.strip()[:20]
        try:
            with psycopg.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT g.phone AS guardian_phone,
                               fg.relationship,
                               fg.is_confirmed,
                               fg.can_receive_sos,
                               fg.created_at::text AS created_at
                        FROM family_guardians fg
                        JOIN users u ON u.id = fg.user_id
                        JOIN users g ON g.id = fg.guardian_id
                        WHERE u.phone = %s
                        ORDER BY fg.created_at ASC;
                        """,
                        (phone,),
                    )
                    return list(cur.fetchall())
        except Exception:
            return []

    @classmethod
    def insert_family_guardian(cls, user_phone: str, guardian_phone: str, relationship: str) -> Optional[bool]:
        dsn = cls.dsn()
        if not dsn:
            return None
        u_phone = user_phone.strip()[:20]
        g_phone = guardian_phone.strip()[:20]
        rel = relationship.strip()[:50]
        try:
            with psycopg.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    uid = cls._ensure_user_id(cur, u_phone)
                    gid = cls._ensure_user_id(cur, g_phone)
                    cur.execute(
                        """
                        INSERT INTO family_guardians (user_id, guardian_id, relationship, is_confirmed, can_receive_sos)
                        VALUES (%s::uuid, %s::uuid, %s, FALSE, TRUE)
                        ON CONFLICT (user_id, guardian_id) DO NOTHING
                        RETURNING id::text;
                        """,
                        (uid, gid, rel),
                    )
                    return cur.fetchone() is not None
        except Exception:
            return None

    @classmethod
    def confirm_family_guardian(cls, user_phone: str, guardian_phone: str) -> Optional[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return None
        u_phone = user_phone.strip()[:20]
        g_phone = guardian_phone.strip()[:20]
        try:
            with psycopg.connect(dsn, row_factory=dict_row, autocommit=True) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        UPDATE family_guardians fg
                        SET is_confirmed = TRUE
                        FROM users u, users g
                        WHERE fg.user_id = u.id
                          AND fg.guardian_id = g.id
                          AND u.phone = %s
                          AND g.phone = %s
                        RETURNING g.phone AS guardian_phone,
                                  fg.relationship,
                                  fg.is_confirmed,
                                  fg.can_receive_sos,
                                  fg.created_at::text AS created_at;
                        """,
                        (u_phone, g_phone),
                    )
                    return cur.fetchone()
        except Exception:
            return None

    @classmethod
    def insert_sos_alert(
        cls,
        user_phone: str,
        suspicious_entity: str,
        risk_score: float,
        incident_type: str,
        lat: float,
        lng: float,
        deliveries: List[Dict[str, Any]],
    ) -> None:
        dsn = cls.dsn()
        if not dsn:
            return
        inc = (incident_type or "").upper()
        if "MANUAL" in inc:
            trigger_source = "MANUAL_BUTTON"
        elif ("TRANSFER" in inc or "QR" in inc) and "CALL" not in inc:
            trigger_source = "RISKY_TRANSACTION"
        else:
            trigger_source = "CALL_SCREENER"
        try:
            with psycopg.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    uid = cls._ensure_user_id(cur, user_phone.strip()[:20])
                    cur.execute(
                        """
                        INSERT INTO sos_alerts (user_id, trigger_source, suspicious_value, risk_score, lat, lng, status)
                        VALUES (%s::uuid, %s, %s, %s, %s, %s, 'ACTIVE')
                        RETURNING id::text;
                        """,
                        (uid, trigger_source, suspicious_entity[:100], float(risk_score), float(lat), float(lng)),
                    )
                    alert_row = cur.fetchone()
                    if not alert_row:
                        return
                    db_alert_id = alert_row[0]
                    for d in deliveries:
                        g_phone = str(d.get("guardian_phone") or "").strip()[:20]
                        if not g_phone:
                            continue
                        gid = cls._ensure_user_id(cur, g_phone)
                        status_val = str(d.get("delivery_status") or "PENDING").upper()
                        if status_val not in ("PENDING", "SENT", "DELIVERED", "FAILED"):
                            status_val = "PENDING"
                        msg_id = str(d["fcm_message_id"])[:100] if d.get("fcm_message_id") else None
                        cur.execute(
                            """
                            INSERT INTO sos_alert_recipients (alert_id, guardian_id, fcm_message_id, delivery_status, delivered_at)
                            VALUES (%s::uuid, %s::uuid, %s, %s, %s);
                            """,
                            (db_alert_id, gid, msg_id, status_val, d.get("delivered_at")),
                        )
        except Exception:
            pass
