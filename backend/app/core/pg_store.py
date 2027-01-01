import json
import os
from typing import Any, Dict, List, Optional, Sequence, Tuple

from backend.app.core.area import public_point
from backend.app.core.config import settings
from backend.app.core.runtime_infra import HotLookupCache, PgConnectionPool

try:
    import psycopg
    from psycopg.rows import dict_row
except ImportError:
    psycopg = None
    dict_row = None


class StoreUnavailable(Exception):
    pass


class EmailInUse(StoreUnavailable):
    pass


class InvalidRecord(ValueError):
    """The database refuses this content, so sending the same request again cannot help."""


def _failure(exc: Exception) -> Exception:
    if isinstance(exc, StoreUnavailable):
        return exc
    refused = (psycopg.DataError, psycopg.IntegrityError, psycopg.errors.ProgramLimitExceeded)
    if isinstance(exc, refused):
        return InvalidRecord("Nội dung quá dài, có ký tự không hợp lệ hoặc trùng với dữ liệu đã có")
    return StoreUnavailable()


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
    def upsert_user(cls, user: Dict[str, Any]) -> Optional[str]:
        """Returns the account id, or None when the phone already belongs to a registered account."""
        dsn = cls.dsn()
        if not dsn:
            return user["user_id"]
        try:
            with PgConnectionPool.connect(dsn, autocommit=True) as conn:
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
                            updated_at = CURRENT_TIMESTAMP
                        WHERE users.hashed_password = 'unclaimed_mobile_account'
                        RETURNING id::text;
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
                    row = cur.fetchone()
                    return row[0] if row else None
        except psycopg.errors.UniqueViolation as exc:
            raise EmailInUse() from exc
        except Exception as exc:
            raise _failure(exc) from exc

    @classmethod
    def get_user_by_phone(cls, phone: str, strict: bool = False) -> Optional[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return None
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT id::text AS user_id, full_name, phone, email, hashed_password, role, status, suspended_until::text AS suspended_until, created_at::text FROM users WHERE phone = %s LIMIT 1;",
                        (phone.strip(),),
                    )
                    return cur.fetchone()
        except Exception as exc:
            if strict:
                raise _failure(exc) from exc
            return None

    @classmethod
    def get_user_by_email(cls, email: str, strict: bool = False) -> Optional[Dict[str, Any]]:
        dsn = cls.dsn()
        clean_email = (email or "").strip().lower()
        if not dsn or not clean_email:
            return None
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT id::text AS user_id, full_name, phone, email, hashed_password, role, status, suspended_until::text AS suspended_until, created_at::text FROM users WHERE lower(email) = %s LIMIT 1;",
                        (clean_email,),
                    )
                    return cur.fetchone()
        except Exception as exc:
            if strict:
                raise _failure(exc) from exc
            return None

    @classmethod
    def update_user_status(cls, phone: str, status: str, suspended_until: Optional[str] = None) -> Optional[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return None
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row, autocommit=True) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        UPDATE users
                        SET status = %s,
                            suspended_until = %s::timestamptz,
                            updated_at = CURRENT_TIMESTAMP
                        WHERE phone = %s
                        RETURNING id::text AS user_id, full_name, phone, email, hashed_password, role, status, suspended_until::text AS suspended_until, created_at::text;
                        """,
                        (status, suspended_until or None, phone.strip()),
                    )
                    return cur.fetchone()
        except Exception as exc:
            raise _failure(exc) from exc

    @classmethod
    def fetch_account(cls, phone: str) -> Optional[Dict[str, Any]]:
        """Unlike get_user_by_phone, raises when the database cannot be read."""
        with PgConnectionPool.connection(cls.dsn(), row_factory=dict_row, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id::text AS user_id, full_name, phone, email, role, status, suspended_until::text AS suspended_until FROM users WHERE phone = %s LIMIT 1;",
                    (phone,),
                )
                return cur.fetchone()

    @classmethod
    def insert_report(cls, record: Dict[str, Any]) -> Optional[str]:
        dsn = cls.dsn()
        if not dsn:
            return None
        try:
            import uuid
            raw_rid = str(record.get("report_id") or "")
            try:
                report_uuid = str(uuid.UUID(raw_rid))
            except ValueError:
                report_uuid = str(uuid.uuid4())
            with PgConnectionPool.connect(dsn, autocommit=True) as conn:
                with conn.transaction(), conn.cursor() as cur:
                    etype = record["entity_type"]
                    if etype not in ("bank_account", "phone_number", "domain", "social_profile"):
                        etype = "bank_account"
                    inc_code = str(record.get("incident_type") or "PHISHING").strip().upper()
                    cur.execute("SELECT id::text FROM incident_categories WHERE code = %s LIMIT 1;", (inc_code,))
                    cat_row = cur.fetchone()
                    cat_id = cat_row[0] if cat_row else None
                    cur.execute(
                        """
                        INSERT INTO scam_reports (id, category_id, entity_type, entity_value, title, description, lat, lng, status, sync_status)
                        VALUES (%s::uuid, %s::uuid, %s, %s, %s, %s, %s, %s, 'PENDING', 'PENDING')
                        RETURNING id::text;
                        """,
                        (
                            report_uuid,
                            cat_id,
                            etype,
                            record["entity_value"],
                            f"[{inc_code}] {record['entity_value']}"[:250],
                            record["description"],
                            record.get("lat"),
                            record.get("lng"),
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
                        from backend.app.core.report_entity_store import ReportEntityStore
                        ReportEntityStore.save_reporter(cur, db_report_id, record.get("reporter_hash"))
                        return db_report_id
        except Exception as exc:
            raise _failure(exc) from exc
        return None

    @classmethod
    def _format_report_row(cls, row: Dict[str, Any]) -> Dict[str, Any]:
        raw_status = str(row.get("status") or "PENDING")
        api_status = "PENDING_VERIFICATION" if raw_status == "PENDING" else raw_status
        title = str(row.get("title") or "")
        inc = row.get("incident_code")
        if not inc and title.startswith("[") and "]" in title:
            inc = title[1 : title.index("]")]
        return {
            "report_id": row["report_id"],
            "entity_type": row["entity_type"],
            "entity_value": row["entity_value"],
            "incident_type": inc or "PHISHING",
            "description": row["description"],
            "status": api_status,
            "sync_status": row.get("sync_status") or "PENDING",
            "reviewer_note": row.get("reviewer_note"),
            "reviewed_at": row.get("reviewed_at"),
            "evidence_phash": (row.get("evidence_phash") or "").strip() or None,
            "evidence_url": row.get("evidence_url"),
            "lat": row.get("lat"),
            "lng": row.get("lng"),
            "created_at": row.get("created_at"),
        }

    @classmethod
    def list_reports(cls, limit: int = 20) -> List[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return []
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT sr.id::text AS report_id,
                               sr.entity_type,
                               sr.entity_value,
                               sr.title,
                               sr.description,
                               sr.status,
                               sr.sync_status,
                               sr.reviewer_note,
                               sr.reviewed_at::text AS reviewed_at,
                               sr.lat,
                               sr.lng,
                               sr.created_at::text AS created_at,
                               ic.code AS incident_code,
                               (SELECT ea.file_url FROM evidence_attachments ea WHERE ea.report_id = sr.id ORDER BY ea.created_at ASC LIMIT 1) AS evidence_url,
                               (SELECT ih.phash FROM image_hashes ih WHERE ih.report_id = sr.id ORDER BY ih.created_at ASC LIMIT 1) AS evidence_phash
                        FROM scam_reports sr
                        LEFT JOIN incident_categories ic ON ic.id = sr.category_id
                        ORDER BY sr.created_at DESC
                        LIMIT %s;
                        """,
                        (max(1, min(limit, 100)),),
                    )
                    rows = [cls._format_report_row(r) for r in cur.fetchall()]
        except Exception:
            return []
        from backend.app.core.report_entity_store import ReportEntityStore
        try:
            return ReportEntityStore.attach(rows)
        except StoreUnavailable:
            return rows

    @classmethod
    def get_report_by_id(cls, report_id: str) -> Optional[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return None
        try:
            import uuid
            uuid.UUID(str(report_id))
        except ValueError:
            return None
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT sr.id::text AS report_id,
                               sr.entity_type,
                               sr.entity_value,
                               sr.title,
                               sr.description,
                               sr.status,
                               sr.sync_status,
                               sr.reviewer_note,
                               sr.reviewed_at::text AS reviewed_at,
                               sr.lat,
                               sr.lng,
                               sr.created_at::text AS created_at,
                               ic.code AS incident_code,
                               (SELECT ea.file_url FROM evidence_attachments ea WHERE ea.report_id = sr.id ORDER BY ea.created_at ASC LIMIT 1) AS evidence_url,
                               (SELECT ih.phash FROM image_hashes ih WHERE ih.report_id = sr.id ORDER BY ih.created_at ASC LIMIT 1) AS evidence_phash
                        FROM scam_reports sr
                        LEFT JOIN incident_categories ic ON ic.id = sr.category_id
                        WHERE sr.id = %s::uuid
                        LIMIT 1;
                        """,
                        (str(report_id),),
                    )
                    row = cur.fetchone()
            from backend.app.core.report_entity_store import ReportEntityStore
            return ReportEntityStore.attach([cls._format_report_row(row)])[0] if row else None
        except Exception as exc:
            raise _failure(exc) from exc

    @staticmethod
    def _domain_host(value: str) -> str:
        host = value.strip().lower().replace("https://", "").replace("http://", "").split("/")[0]
        return host[4:] if host.startswith("www.") else host

    @classmethod
    def _has_approved_report(cls, cur: Any, entity_type: str, entity_value: str) -> bool:
        from backend.app.core.report_entity_store import ReportEntityStore
        if cls._is_main_entity_of_approved_report(cur, entity_type, entity_value):
            return True
        value = cls._domain_host(entity_value) if entity_type == "domain" else entity_value
        return ReportEntityStore.named_in_approved_report(cur, entity_type, value)

    @classmethod
    def _is_main_entity_of_approved_report(cls, cur: Any, entity_type: str, entity_value: str) -> bool:
        if entity_type == "domain":
            host = cls._domain_host(entity_value)
            cur.execute(
                """
                SELECT entity_value FROM scam_reports
                WHERE entity_type = %s AND status = 'APPROVED' AND strpos(lower(entity_value), %s) > 0;
                """,
                (entity_type, host),
            )
            return any(cls._domain_host(row[0]) == host for row in cur.fetchall())
        cur.execute(
            "SELECT 1 FROM scam_reports WHERE entity_type = %s AND entity_value = %s AND status = 'APPROVED' LIMIT 1;",
            (entity_type, entity_value),
        )
        return cur.fetchone() is not None

    @classmethod
    def _sync_reported_entity_table(cls, cur: Any, entity_type: str, entity_value: str, mark_blacklisted: bool) -> None:
        val = entity_value.strip()
        if not val:
            return
        if entity_type == "phone_number":
            if mark_blacklisted:
                cur.execute(
                    """
                    INSERT INTO phone_numbers (phone_number, risk_level, total_reports, is_blacklisted, first_reported_at, last_reported_at)
                    VALUES (%s, 'CRITICAL', 1, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                    ON CONFLICT (phone_number) DO UPDATE SET
                        risk_level = 'CRITICAL',
                        is_blacklisted = TRUE,
                        total_reports = phone_numbers.total_reports + 1,
                        last_reported_at = CURRENT_TIMESTAMP;
                    """,
                    (val[:20],),
                )
            else:
                cur.execute(
                    "UPDATE phone_numbers SET risk_level = 'SAFE', is_blacklisted = FALSE WHERE phone_number = %s;",
                    (val[:20],),
                )
        elif entity_type == "bank_account":
            cur.execute("SELECT id::text FROM banks ORDER BY is_active DESC, created_at ASC LIMIT 1;")
            b_row = cur.fetchone()
            if not b_row:
                return
            bank_id = b_row["id"] if isinstance(b_row, dict) else b_row[0]
            if mark_blacklisted:
                cur.execute(
                    """
                    INSERT INTO bank_accounts (bank_id, account_number, risk_level, total_reports, is_blacklisted, first_reported_at, last_reported_at)
                    VALUES (%s::uuid, %s, 'CRITICAL', 1, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                    ON CONFLICT (bank_id, account_number) DO UPDATE SET
                        risk_level = 'CRITICAL',
                        is_blacklisted = TRUE,
                        total_reports = bank_accounts.total_reports + 1,
                        last_reported_at = CURRENT_TIMESTAMP;
                    """,
                    (bank_id, val[:50]),
                )
            else:
                cur.execute(
                    "UPDATE bank_accounts SET risk_level = 'SAFE', is_blacklisted = FALSE WHERE account_number = %s;",
                    (val[:50],),
                )
        elif entity_type == "domain":
            host = cls._domain_host(val)
            if not host:
                return
            if mark_blacklisted:
                cur.execute(
                    """
                    INSERT INTO malicious_domains (domain, original_url, threat_type, is_active, reported_count)
                    VALUES (%s, %s, 'PHISHING', TRUE, 1)
                    ON CONFLICT (domain) DO UPDATE SET
                        is_active = TRUE,
                        reported_count = malicious_domains.reported_count + 1;
                    """,
                    (host[:255], val),
                )
            else:
                cur.execute("UPDATE malicious_domains SET is_active = FALSE WHERE domain = %s;", (host[:255],))
        elif entity_type == "social_profile":
            if mark_blacklisted:
                cur.execute(
                    """
                    INSERT INTO social_profiles (platform, profile_url, risk_level, total_reports, is_blacklisted, first_reported_at, last_reported_at)
                    VALUES ('OTHER', %s, 'CRITICAL', 1, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                    ON CONFLICT (profile_url) DO UPDATE SET
                        risk_level = 'CRITICAL',
                        is_blacklisted = TRUE,
                        total_reports = social_profiles.total_reports + 1,
                        last_reported_at = CURRENT_TIMESTAMP;
                    """,
                    (val[:255],),
                )
            else:
                cur.execute(
                    "UPDATE social_profiles SET risk_level = 'SAFE', is_blacklisted = FALSE WHERE profile_url = %s;",
                    (val[:255],),
                )
        HotLookupCache.invalidate(f"graph_risk:{val}", f"pg_blacklist:{val}", f"domain:{val}")

    @classmethod
    def update_report_moderation(
        cls,
        report_id: str,
        decision: str,
        sync_status: str,
        reviewer_note: str,
        lat: Optional[float] = None,
        lng: Optional[float] = None,
        community_group: Optional[str] = None,
        alert_title: Optional[str] = None,
        related_entities: Sequence[Tuple[str, str]] = (),
    ) -> Optional[bool]:
        """False when the database no longer has this report."""
        dsn = cls.dsn()
        if not dsn:
            return None
        try:
            import uuid
            uuid.UUID(str(report_id))
        except ValueError:
            return None
        pg_sync = sync_status if sync_status in ("PENDING", "SYNCED", "FAILED") else "SYNCED"
        try:
            with PgConnectionPool.connect(dsn, autocommit=True) as conn:
                with conn.transaction(), conn.cursor() as cur:
                    cur.execute(
                        """
                        UPDATE scam_reports
                        SET status = %s,
                            sync_status = %s,
                            reviewer_note = %s,
                            reviewed_at = CURRENT_TIMESTAMP,
                            lat = %s,
                            lng = %s
                        WHERE id = %s::uuid
                        RETURNING entity_type, entity_value;
                        """,
                        (decision, pg_sync, reviewer_note, lat, lng, str(report_id)),
                    )
                    updated = cur.fetchone()
                    if updated and decision == "APPROVED":
                        from backend.app.core.report_entity_store import ReportEntityStore
                        dropped = ReportEntityStore.replace(cur, str(report_id), related_entities)
                        for entity_type, value in [(updated[0], updated[1]), *related_entities]:
                            cls._sync_reported_entity_table(cur, entity_type, value, mark_blacklisted=True)
                        for entity_type, value in dropped:
                            if not cls._has_approved_report(cur, entity_type, value):
                                cls._sync_reported_entity_table(cur, entity_type, value, mark_blacklisted=False)
                        cur.execute("DELETE FROM area_alerts WHERE report_id = %s::uuid;", (str(report_id),))
                        if lat is not None and lng is not None and alert_title:
                            cur.execute(
                                """
                                INSERT INTO area_alerts (report_id, lat, lng, radius_m, community_group, content)
                                VALUES (%s::uuid, %s, %s, 3000, %s, %s);
                                """,
                                (str(report_id), *public_point(lat, lng), (community_group or "")[:100] or None, alert_title),
                            )
                    return updated is not None
        except Exception as exc:
            raise _failure(exc) from exc

    @classmethod
    def list_unsynced_approved_reports(cls, include_synced: bool = False) -> List[Dict[str, Any]]:
        condition = "sr.status = 'APPROVED'"
        if not include_synced:
            condition += " AND sr.sync_status IN ('FAILED', 'PENDING')"
        return cls._list_outbox_reports(condition)

    @classmethod
    def list_unsynced_accepted_disputes(cls, include_synced: bool = False) -> List[Dict[str, Any]]:
        condition = "d.report_id = sr.id AND d.status = 'ACCEPTED'"
        if not include_synced:
            condition += " AND d.sync_status IN ('FAILED', 'PENDING')"
        return cls._list_outbox_reports(
            f"sr.status = 'DISPUTED' AND EXISTS (SELECT 1 FROM disputes d WHERE {condition})"
        )

    @classmethod
    def _list_outbox_reports(cls, condition: str) -> List[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return []
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        f"""
                        SELECT sr.id::text AS report_id,
                               sr.entity_type,
                               sr.entity_value,
                               sr.title,
                               sr.description,
                               sr.status,
                               sr.sync_status,
                               sr.created_at::text AS created_at,
                               ic.code AS incident_code,
                               (SELECT ih.phash FROM image_hashes ih WHERE ih.report_id = sr.id ORDER BY ih.created_at ASC LIMIT 1) AS evidence_phash
                        FROM scam_reports sr
                        LEFT JOIN incident_categories ic ON ic.id = sr.category_id
                        WHERE {condition};
                        """
                    )
                    return [cls._format_report_row(r) for r in cur.fetchall()]
        except Exception:
            return []

    @classmethod
    def update_sync_status(cls, report_ids: List[str], sync_status: str, disputes: bool = False) -> None:
        dsn = cls.dsn()
        if not dsn:
            return
        import uuid
        ids = []
        for report_id in report_ids:
            try:
                ids.append(str(uuid.UUID(str(report_id))))
            except ValueError:
                continue
        if not ids:
            return
        pg_sync = sync_status if sync_status in ("PENDING", "SYNCED", "FAILED") else "SYNCED"
        try:
            with PgConnectionPool.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "UPDATE scam_reports SET sync_status = %s WHERE id = ANY(%s::uuid[]);",
                        (pg_sync, ids),
                    )
                    if disputes:
                        cur.execute(
                            "UPDATE disputes SET sync_status = %s WHERE report_id = ANY(%s::uuid[]) AND status = 'ACCEPTED';",
                            (pg_sync, ids),
                        )
        except Exception:
            pass

    @classmethod
    def list_area_alerts(cls, limit: int = 200) -> List[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return []
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT aa.report_id::text AS id,
                               aa.content AS title,
                               aa.lat,
                               aa.lng,
                               aa.community_group,
                               aa.sent_at::text AS reported_at
                        FROM area_alerts aa
                        JOIN scam_reports sr ON sr.id = aa.report_id
                        WHERE sr.status = 'APPROVED'
                        ORDER BY aa.sent_at DESC
                        LIMIT %s;
                        """,
                        (max(1, min(limit, 500)),),
                    )
                    return [
                        {
                            "id": r["id"],
                            "title": r["title"],
                            "lat": float(r["lat"]),
                            "lng": float(r["lng"]),
                            "community_group": r["community_group"],
                            "reported_at": r["reported_at"],
                            "risk_level": "CRITICAL",
                        }
                        for r in cur.fetchall()
                    ]
        except Exception:
            return []

    @classmethod
    def insert_dispute(cls, record: Dict[str, Any]) -> Optional[str]:
        dsn = cls.dsn()
        if not dsn:
            return None
        try:
            import uuid
            uuid.UUID(str(record["report_id"]))
        except ValueError:
            return None
        try:
            with PgConnectionPool.connect(dsn, autocommit=True) as conn:
                with conn.transaction(), conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO disputes (
                            report_id, applicant_name, applicant_phone, citizen_id_hash,
                            reason, citizen_id_front_url, citizen_id_back_url, bank_confirmation_url,
                            status, sync_status, deadline_at, applicant_id
                        )
                        VALUES (%s::uuid, %s, %s, %s, %s, %s, %s, %s, 'PROCESSING', 'PENDING', %s::timestamptz,
                                (SELECT u.id FROM users u WHERE u.phone = %s LIMIT 1))
                        RETURNING id::text;
                        """,
                        (
                            str(record["report_id"]),
                            record["applicant_name"][:100],
                            record["applicant_phone"][:20],
                            record["citizen_id_hash"][:64],
                            record["reason"],
                            record["citizen_id_front_url"],
                            record["citizen_id_back_url"],
                            record.get("bank_confirmation_url"),
                            record.get("deadline_at"),
                            record.get("applicant_account"),
                        ),
                    )
                    row = cur.fetchone()
                    if row and record["status"] == "ACCEPTED":
                        cls._decide_dispute(cur, row[0], "ACCEPTED", "PENDING", record["resolution_note"])
                    return row[0] if row else None
        except Exception as exc:
            raise _failure(exc) from exc

    @classmethod
    def list_disputes(cls, limit: int = 20) -> List[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return []
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT id::text AS dispute_id,
                               report_id::text AS report_id,
                               applicant_name,
                               applicant_phone,
                               citizen_id_hash,
                               reason,
                               citizen_id_front_url,
                               citizen_id_back_url,
                               bank_confirmation_url,
                               status,
                               sync_status,
                               resolution_note,
                               deadline_at::text AS deadline_at,
                               resolved_at::text AS resolved_at,
                               created_at::text AS created_at
                        FROM disputes
                        ORDER BY status = 'PROCESSING' DESC,
                                 CASE WHEN status = 'PROCESSING' THEN deadline_at END ASC,
                                 created_at DESC
                        LIMIT %s;
                        """,
                        (max(1, min(limit, 100)),),
                    )
                    return [dict(r) for r in cur.fetchall()]
        except Exception:
            return []

    @classmethod
    def get_dispute_by_id(cls, dispute_id: str) -> Optional[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return None
        try:
            import uuid
            uuid.UUID(str(dispute_id))
        except ValueError:
            return None
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT id::text AS dispute_id,
                               report_id::text AS report_id,
                               applicant_name,
                               applicant_phone,
                               citizen_id_hash,
                               reason,
                               citizen_id_front_url,
                               citizen_id_back_url,
                               bank_confirmation_url,
                               status,
                               sync_status,
                               resolution_note,
                               deadline_at::text AS deadline_at,
                               resolved_at::text AS resolved_at,
                               created_at::text AS created_at
                        FROM disputes
                        WHERE id = %s::uuid
                        LIMIT 1;
                        """,
                        (str(dispute_id),),
                    )
                    row = cur.fetchone()
                    return dict(row) if row else None
        except Exception as exc:
            raise _failure(exc) from exc

    @classmethod
    def _decide_dispute(cls, cur: Any, dispute_id: str, decision: str, pg_sync: str, resolution_note: str) -> bool:
        cur.execute(
            """
            UPDATE disputes
            SET status = %s,
                sync_status = %s,
                resolution_note = %s,
                resolved_at = CURRENT_TIMESTAMP
            WHERE id = %s::uuid
            RETURNING report_id::text;
            """,
            (decision, pg_sync, resolution_note, str(dispute_id)),
        )
        d_row = cur.fetchone()
        if d_row and decision == "ACCEPTED":
            rep_id = d_row[0]
            cur.execute(
                "UPDATE scam_reports SET status = 'DISPUTED' WHERE id = %s::uuid RETURNING entity_type, entity_value;",
                (rep_id,),
            )
            r_row = cur.fetchone()
            if r_row:
                from backend.app.core.report_entity_store import ReportEntityStore
                named = [(r_row[0], r_row[1]), *ReportEntityStore.related(cur, rep_id)]
                for entity_type, value in dict.fromkeys(named):
                    if not cls._has_approved_report(cur, entity_type, value):
                        cls._sync_reported_entity_table(cur, entity_type, value, mark_blacklisted=False)
        return d_row is not None

    @classmethod
    def resolve_dispute(cls, dispute_id: str, decision: str, sync_status: str, resolution_note: str) -> Optional[bool]:
        """False when the database no longer has this dispute."""
        dsn = cls.dsn()
        if not dsn:
            return None
        try:
            import uuid
            uuid.UUID(str(dispute_id))
        except ValueError:
            return None
        pg_sync = sync_status if sync_status in ("PENDING", "SYNCED", "FAILED") else "SYNCED"
        try:
            with PgConnectionPool.connect(dsn, autocommit=True) as conn:
                with conn.transaction(), conn.cursor() as cur:
                    return cls._decide_dispute(cur, dispute_id, decision, pg_sync, resolution_note)
        except Exception as exc:
            raise _failure(exc) from exc

    @classmethod
    def list_lookup_history(cls, user_id: str, limit: int = 20) -> List[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn or not user_id:
            return []
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT id::text AS id, user_id::text AS user_id, channel, entity_type, entity_value,
                               credit_score, risk_level, penalty_breakdown, what_if_text, created_at::text AS created_at
                        FROM lookup_history
                        WHERE user_id = (SELECT id FROM users WHERE id::text = %s OR phone = %s LIMIT 1)
                        ORDER BY created_at DESC, id DESC
                        LIMIT %s;
                        """,
                        (str(user_id), str(user_id), max(1, min(limit, 100))),
                    )
                    return [cls._history_item(dict(r)) for r in cur.fetchall()]
        except Exception:
            return []

    @classmethod
    def list_audit_logs(cls, limit: int = 50) -> List[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return []
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT a.id::text AS id,
                               COALESCE(a.actor_id::text, CASE WHEN a.action LIKE 'AUTO%%' THEN 'system' ELSE 'admin' END) AS actor_id,
                               u.full_name AS actor_name, u.phone AS actor_phone,
                               a.action, a.target_table, a.target_id::text AS target_id,
                               a.old_values, a.new_values, a.created_at::text AS created_at
                        FROM audit_logs a
                        LEFT JOIN users u ON u.id = a.actor_id
                        ORDER BY a.created_at DESC
                        LIMIT %s;
                        """,
                        (max(1, min(limit, 200)),),
                    )
                    return [dict(r) for r in cur.fetchall()]
        except Exception:
            return []

    @classmethod
    def get_system_configs(cls) -> Dict[str, Any]:
        dsn = cls.dsn()
        if not dsn:
            return {}
        hit, cached = HotLookupCache.get("system_configs")
        if hit and isinstance(cached, dict):
            return cached
        try:
            with PgConnectionPool.connection(dsn, row_factory=dict_row, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT config_key, config_value, value_type FROM system_configs;")
                    out: Dict[str, Any] = {}
                    for r in cur.fetchall():
                        k = r["config_key"]
                        v = r["config_value"]
                        vt = (r["value_type"] or "STRING").upper()
                        if vt == "FLOAT":
                            out[k] = float(v)
                        elif vt == "INT":
                            out[k] = int(float(v))
                        elif vt == "BOOLEAN":
                            out[k] = str(v).lower() in ("true", "1", "yes")
                        else:
                            out[k] = v
                    HotLookupCache.set("system_configs", out, ttl_sec=300)
                    return out
        except Exception:
            return {}

    @classmethod
    def upsert_system_configs(cls, updates: Dict[str, Any]) -> None:
        dsn = cls.dsn()
        if not dsn or not updates:
            return
        try:
            with PgConnectionPool.connection(dsn, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
                with conn.transaction(), conn.cursor() as cur:
                    for key, val in updates.items():
                        if isinstance(val, bool):
                            vt = "BOOLEAN"
                        elif isinstance(val, int):
                            vt = "INT"
                        elif isinstance(val, float):
                            vt = "FLOAT"
                        else:
                            vt = "STRING"
                        cur.execute(
                            """
                            INSERT INTO system_configs (config_key, config_value, value_type, updated_at)
                            VALUES (%s, %s, %s, CURRENT_TIMESTAMP)
                            ON CONFLICT (config_key) DO UPDATE SET
                                config_value = EXCLUDED.config_value,
                                updated_at = CURRENT_TIMESTAMP;
                            """,
                            (str(key)[:100], str(val)[:255], vt),
                        )
            HotLookupCache.invalidate("system_configs")
        except Exception as exc:
            raise _failure(exc) from exc

    @staticmethod
    def _history_item(row: Dict[str, Any]) -> Dict[str, Any]:
        details = dict(row.get("penalty_breakdown") or {})
        if "is_whitelisted" in details:
            row["is_whitelisted"] = details.pop("is_whitelisted") is True
        row["penalty_breakdown"] = details
        return row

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
            if channel == "MOBILE":
                channel = "ANDROID"
            if channel not in ("WEB", "ANDROID", "API"):
                channel = "API"
            user_key = str(entry.get("user_id") or "")[:64]
            details = dict(entry.get("penalty_breakdown") or {})
            if "is_whitelisted" in entry:
                details["is_whitelisted"] = entry["is_whitelisted"]
            with PgConnectionPool.connection(dsn, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO lookup_history (id, user_id, channel, entity_type, entity_value, credit_score, risk_level, penalty_breakdown, what_if_text, created_at)
                        VALUES (%s, (SELECT id FROM users WHERE id::text = %s OR phone = %s LIMIT 1), %s, %s, %s, %s, %s, %s::jsonb, %s, %s);
                        """,
                        (
                            entry["id"],
                            user_key,
                            user_key,
                            channel,
                            etype,
                            entry["entity_value"][:255],
                            float(entry["credit_score"]),
                            entry["risk_level"],
                            json.dumps(details),
                            entry.get("what_if_text") or "",
                            entry["created_at"],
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
            with PgConnectionPool.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO audit_logs (actor_id, action, target_table, target_id, old_values, new_values)
                        VALUES ((SELECT id FROM users WHERE id::text = %s OR phone = %s LIMIT 1), %s, %s, %s::uuid, %s::jsonb, %s::jsonb);
                        """,
                        (
                            str(entry.get("actor_id") or ""),
                            str(entry.get("actor_id") or ""),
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
        cache_key = f"domain:{domain}"
        hit, cached = HotLookupCache.get(cache_key)
        if hit:
            return cached
        try:
            with PgConnectionPool.connection(dsn, row_factory=dict_row, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT threat_type, target_brand FROM malicious_domains WHERE domain = %s AND is_active LIMIT 1;",
                        (domain,),
                    )
                    row = cur.fetchone()
                    result = dict(row) if row else None
                    HotLookupCache.set(cache_key, result, ttl_sec=300)
                    return result
        except Exception:
            return None

    @classmethod
    def find_blacklisted_entity(cls, entity_value: str) -> Optional[str]:
        dsn = cls.dsn()
        if not dsn or not entity_value:
            return None
        val = entity_value.strip()
        cache_key = f"pg_blacklist:{val}"
        hit, cached = HotLookupCache.get(cache_key)
        if hit:
            return cached
        with PgConnectionPool.connection(dsn, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT 1 FROM phone_numbers WHERE phone_number = %s AND is_blacklisted = TRUE LIMIT 1;",
                    (val[:20],),
                )
                if cur.fetchone():
                    reason = "Số điện thoại nằm trong danh sách đen đã xác minh trên hệ thống"
                    HotLookupCache.set(cache_key, reason, ttl_sec=180)
                    return reason
                cur.execute(
                    "SELECT 1 FROM bank_accounts WHERE account_number = %s AND is_blacklisted = TRUE LIMIT 1;",
                    (val[:50],),
                )
                if cur.fetchone():
                    reason = "Số tài khoản nằm trong danh sách đen đã xác minh trên hệ thống"
                    HotLookupCache.set(cache_key, reason, ttl_sec=180)
                    return reason
                cur.execute(
                    "SELECT 1 FROM social_profiles WHERE profile_url = %s AND is_blacklisted = TRUE LIMIT 1;",
                    (val[:255],),
                )
                if cur.fetchone():
                    reason = "Tài khoản mạng xã hội nằm trong danh sách đen đã xác minh"
                    HotLookupCache.set(cache_key, reason, ttl_sec=180)
                    return reason
        HotLookupCache.set(cache_key, None, ttl_sec=120)
        return None

    @classmethod
    def fetch_approved_phashes(cls) -> List[str]:
        dsn = cls.dsn()
        if not dsn:
            return []
        hit, cached = HotLookupCache.get("approved_phashes")
        if hit and isinstance(cached, list):
            return cached
        try:
            with PgConnectionPool.connection(dsn, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT DISTINCT ih.phash
                        FROM image_hashes ih
                        JOIN scam_reports sr ON sr.id = ih.report_id
                        WHERE sr.status = 'APPROVED';
                        """
                    )
                    phashes = [row[0].strip() for row in cur.fetchall()]
                    HotLookupCache.set("approved_phashes", phashes, ttl_sec=120)
                    return phashes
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
            with PgConnectionPool.connect(dsn, row_factory=dict_row) as conn:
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
        cleaned = bank_bin.strip()
        cache_key = f"bank_bin:{cleaned}"
        hit, cached = HotLookupCache.get(cache_key)
        if hit:
            return cached
        try:
            with PgConnectionPool.connection(dsn, row_factory=dict_row, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT bin, code, short_name, name FROM banks WHERE bin = %s AND is_active = TRUE LIMIT 1;",
                        (cleaned,),
                    )
                    row = cur.fetchone()
                    result = dict(row) if row else None
                    HotLookupCache.set(cache_key, result, ttl_sec=600)
                    return result
        except Exception:
            return None

    @classmethod
    def upsert_bank(cls, record: Dict[str, Any]) -> None:
        dsn = cls.dsn()
        if not dsn:
            return
        try:
            with PgConnectionPool.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO banks (bin, code, short_name, name, account_no_regex, is_napas_supported, is_active, logo_url)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                        ON CONFLICT (bin) DO UPDATE SET
                            code = EXCLUDED.code,
                            short_name = EXCLUDED.short_name,
                            name = EXCLUDED.name,
                            account_no_regex = EXCLUDED.account_no_regex,
                            is_napas_supported = EXCLUDED.is_napas_supported,
                            is_active = EXCLUDED.is_active,
                            logo_url = COALESCE(EXCLUDED.logo_url, banks.logo_url);
                        """,
                        (
                            record["bin"],
                            record["code"],
                            record["short_name"],
                            record["name"],
                            record.get("account_no_regex", r"^[0-9]{6,19}$"),
                            bool(record.get("is_napas_supported", True)),
                            bool(record.get("is_active", True)),
                            record.get("logo_url"),
                        ),
                    )
        except Exception as exc:
            raise _failure(exc) from exc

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
    def upsert_user_device(
        cls,
        user_phone: str,
        fcm_token: str,
        device_state: str = "ONLINE",
        device_id: Optional[str] = None,
        capabilities: Optional[List[str]] = None,
        keep: int = 5,
    ) -> None:
        dsn = cls.dsn()
        if not dsn:
            return
        state = (device_state or "ONLINE").strip().upper()[:50]
        is_active = state != "EXPIRED"
        token = fcm_token.strip()
        phone = user_phone.strip()[:20]
        try:
            with PgConnectionPool.connect(dsn, autocommit=True) as conn:
                with conn.transaction(), conn.cursor() as cur:
                    uid = cls._ensure_user_id(cur, phone)
                    device_uuid = device_id or f"android_{phone}"
                    cur.execute(
                        """
                        DELETE FROM user_devices
                        WHERE user_id = %s::uuid AND fcm_token <> %s
                          AND (device_uuid = %s OR id IN (
                              SELECT id FROM user_devices WHERE user_id = %s::uuid AND fcm_token <> %s
                              ORDER BY last_active_at DESC NULLS LAST OFFSET %s));
                        """,
                        (uid, token, device_uuid, uid, token, keep - 1),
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
                        (uid, device_uuid, token, state, is_active),
                    )
                    cls._save_capabilities(conn, cur, token, capabilities or [])
        except Exception as exc:
            raise _failure(exc) from exc

    @staticmethod
    def _save_capabilities(conn: Any, cur: Any, token: str, capabilities: List[str]) -> None:
        """Without 06-family.sql the device still gets SOS, it only counts as one that shows no invitations."""
        try:
            with conn.transaction():
                cur.execute("UPDATE user_devices SET capabilities = %s WHERE fcm_token = %s;", (capabilities, token))
        except psycopg.errors.UndefinedColumn:
            pass

    @classmethod
    def delete_user_device(cls, user_phone: str, fcm_token: str) -> bool:
        dsn = cls.dsn()
        if not dsn:
            return False
        try:
            with PgConnectionPool.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        DELETE FROM user_devices ud USING users u
                        WHERE u.id = ud.user_id AND u.phone = %s AND ud.fcm_token = %s
                        RETURNING 1;
                        """,
                        (user_phone.strip()[:20], fcm_token.strip()),
                    )
                    return cur.fetchone() is not None
        except Exception as exc:
            raise _failure(exc) from exc

    @classmethod
    def list_user_devices(cls, user_phone: str) -> List[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return []
        phone = user_phone.strip()[:20]
        try:
            with PgConnectionPool.connection(dsn, row_factory=dict_row, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT ud.fcm_token,
                               COALESCE(ud.device_model, 'ONLINE') AS device_state,
                               ud.is_active,
                               ud.device_uuid,
                               to_jsonb(ud) -> 'capabilities' AS capabilities,
                               COALESCE(ud.last_active_at, ud.created_at)::text AS updated_at
                        FROM user_devices ud
                        JOIN users u ON u.id = ud.user_id
                        WHERE u.phone = %s
                        ORDER BY ud.last_active_at DESC NULLS LAST, ud.created_at DESC;
                        """,
                        (phone,),
                    )
                    rows = cur.fetchall()
                    ids = [str(r.get("device_uuid") or "") for r in rows]
                    return [
                        {
                            "user_phone": phone,
                            "fcm_token": r["fcm_token"],
                            "device_state": "EXPIRED" if not r["is_active"] else r["device_state"],
                            "device_id": None if device_id.startswith("android_") else device_id or None,
                            "capabilities": r.get("capabilities") or [],
                            "updated_at": r["updated_at"],
                        }
                        for r, device_id in zip(rows, ids)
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
            with PgConnectionPool.connection(dsn, row_factory=dict_row, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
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
            with PgConnectionPool.connect(dsn, autocommit=True) as conn:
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
        except Exception as exc:
            raise _failure(exc) from exc

    @classmethod
    def list_family_links(cls, phone: str) -> Optional[Dict[str, List[Dict[str, Any]]]]:
        dsn = cls.dsn()
        if not dsn:
            return None
        cleaned = phone.strip()[:20]
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT g.phone AS phone,
                               g.full_name,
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
                        (cleaned,),
                    )
                    guardians = [dict(r) for r in cur.fetchall()]
                    cur.execute(
                        """
                        SELECT u.phone AS phone,
                               u.full_name,
                               fg.relationship,
                               fg.is_confirmed,
                               fg.can_receive_sos,
                               fg.created_at::text AS created_at
                        FROM family_guardians fg
                        JOIN users u ON u.id = fg.user_id
                        JOIN users g ON g.id = fg.guardian_id
                        WHERE g.phone = %s
                        ORDER BY fg.created_at ASC;
                        """,
                        (cleaned,),
                    )
                    wards = [dict(r) for r in cur.fetchall()]
                    return {"guardians": guardians, "wards": wards}
        except Exception:
            return None

    @classmethod
    def delete_family_guardian(cls, user_phone: str, guardian_phone: str) -> Optional[bool]:
        dsn = cls.dsn()
        if not dsn:
            return None
        try:
            with PgConnectionPool.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        DELETE FROM family_guardians fg
                        USING users u, users g
                        WHERE fg.user_id = u.id
                          AND fg.guardian_id = g.id
                          AND u.phone = %s
                          AND g.phone = %s
                        RETURNING fg.id::text;
                        """,
                        (user_phone.strip()[:20], guardian_phone.strip()[:20]),
                    )
                    return cur.fetchone() is not None
        except Exception as exc:
            raise _failure(exc) from exc

    @classmethod
    def confirm_family_guardian(cls, user_phone: str, guardian_phone: str) -> Optional[Dict[str, Any]]:
        dsn = cls.dsn()
        if not dsn:
            return None
        u_phone = user_phone.strip()[:20]
        g_phone = guardian_phone.strip()[:20]
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row, autocommit=True) as conn:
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
        except Exception as exc:
            raise _failure(exc) from exc

    @classmethod
    def list_sos_alerts_for(cls, phones: List[str], limit: int = 20) -> Optional[List[Dict[str, Any]]]:
        dsn = cls.dsn()
        if not dsn:
            return None
        if not phones:
            return []
        try:
            with PgConnectionPool.connect(dsn, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT a.id::text AS alert_id, u.phone AS user_phone, a.suspicious_value AS suspicious_entity,
                               a.risk_score AS credit_score, a.trigger_source, a.lat, a.lng, a.status,
                               a.created_at::text AS sent_time
                        FROM sos_alerts a JOIN users u ON u.id = a.user_id
                        WHERE u.phone = ANY(%s)
                        ORDER BY a.created_at DESC
                        LIMIT %s;
                        """,
                        (phones, limit),
                    )
                    return list(cur.fetchall())
        except Exception:
            return None

    @classmethod
    def insert_sos_alert(
        cls,
        user_phone: str,
        suspicious_entity: str,
        risk_score: float,
        incident_type: str,
        lat: Optional[float],
        lng: Optional[float],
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
            with PgConnectionPool.connect(dsn, autocommit=True) as conn:
                with conn.cursor() as cur:
                    uid = cls._ensure_user_id(cur, user_phone.strip()[:20])
                    cur.execute(
                        """
                        INSERT INTO sos_alerts (user_id, trigger_source, suspicious_value, risk_score, lat, lng, status)
                        VALUES (%s::uuid, %s, %s, %s, %s, %s, 'ACTIVE')
                        RETURNING id::text;
                        """,
                        (
                            uid,
                            trigger_source,
                            suspicious_entity[:100],
                            float(risk_score),
                            float(lat) if lat is not None else None,
                            float(lng) if lng is not None else None,
                        ),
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
