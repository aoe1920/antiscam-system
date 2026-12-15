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
                        SET status = EXCLUDED.status,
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
