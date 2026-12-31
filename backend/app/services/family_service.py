import re
import threading
import time
import uuid
from collections import OrderedDict
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Callable, Dict, Iterator, List, Optional, Set, Tuple

from backend.app.core.config import settings
from backend.app.core.pg_store import SupabasePgStore
from backend.app.core.runtime_infra import PgConnectionPool
from backend.app.services.family_code_service import (
    CODE_TTL_SEC,
    ExpiredCode,
    InvalidCode,
    check_code,
    code_hash,
    new_code_with_qr,
)

try:
    import psycopg
    from psycopg.rows import dict_row
except ImportError:
    psycopg = None
    dict_row = None

FAMILY_MAX_MEMBERS = 20
INVITES_PER_HOUR = 20
_PLACEHOLDER_NAME = re.compile(r"^SmartGuard \d{4}$")


class FamilyError(Exception):
    def __init__(self, status_code: int, code: str, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _clean_name(name: Optional[str]) -> Optional[str]:
    if not name or _PLACEHOLDER_NAME.match(name.strip()):
        return None
    return name.strip()


Contact = Tuple[List[str], Optional[str]]


class _MemoryTx:
    def __init__(self, store: "MemoryFamilyStore"):
        self.s = store
        self.contacts: Dict[str, Optional[Contact]] = {}

    def active_family_of(self, phone: str) -> Optional[str]:
        for (fid, p), m in self.s.members.items():
            if p == phone and m["status"] == "active":
                return fid
        return None

    def family_owner(self, fid: str) -> Optional[str]:
        fam = self.s.families.get(fid)
        return fam["owner"] if fam else None

    def members_of(self, fid: str) -> List[Dict[str, Any]]:
        rows = [dict(m, full_name=self.s.name_of(m["phone"])) for (f, _), m in self.s.members.items() if f == fid]
        rows.sort(key=lambda m: (m["joined_at"] is None, m["joined_at"] or "", m["created_at"]))
        return rows

    def pending_for(self, phone: str) -> List[Dict[str, Any]]:
        out = []
        for (fid, p), m in self.s.members.items():
            if p != phone or m["status"] != "pending":
                continue
            owner = self.s.families[fid]["owner"]
            out.append(
                {
                    "family_id": fid,
                    "owner_phone": owner,
                    "owner_name": self.s.name_of(owner),
                    "invited_by_phone": m["invited_by"],
                    "invited_by_name": self.s.name_of(m["invited_by"]) if m["invited_by"] else None,
                    "member_count": sum(1 for (f, _), x in self.s.members.items() if f == fid and x["status"] == "active"),
                    "invited_at": m["created_at"],
                }
            )
        out.sort(key=lambda r: r["invited_at"], reverse=True)
        return out

    def count_members(self, fid: str) -> int:
        return sum(1 for (f, _) in self.s.members if f == fid)

    def create_family(self, owner: str) -> str:
        fid = str(uuid.uuid4())
        now = _now()
        self.s.families[fid] = {"id": fid, "owner": owner, "created_at": now}
        self.s.members[(fid, owner)] = {"phone": owner, "status": "active", "invited_by": None, "created_at": now, "joined_at": now}
        return fid

    def add_pending(self, fid: str, phone: str, invited_by: str) -> None:
        self.s.members[(fid, phone)] = {"phone": phone, "status": "pending", "invited_by": invited_by, "created_at": _now(), "joined_at": None}

    def member_status(self, fid: str, phone: str) -> Optional[str]:
        m = self.s.members.get((fid, phone))
        return m["status"] if m else None

    def activate(self, fid: str, phone: str) -> None:
        m = self.s.members[(fid, phone)]
        m["status"] = "active"
        m["joined_at"] = _now()

    def delete_member(self, fid: str, phone: str) -> bool:
        return self.s.members.pop((fid, phone), None) is not None

    def delete_pending_except(self, phone: str, keep_fid: str) -> None:
        for key in [k for k, m in self.s.members.items() if k[1] == phone and k[0] != keep_fid and m["status"] == "pending"]:
            del self.s.members[key]

    def set_owner(self, fid: str, phone: str) -> None:
        self.s.families[fid]["owner"] = phone

    def delete_family(self, fid: str) -> None:
        self.s.families.pop(fid, None)
        for key in [k for k in self.s.members if k[0] == fid]:
            del self.s.members[key]

    def set_mute(self, phone: str, target: str, muted: bool) -> None:
        if muted:
            self.s.mutes.add((phone, target))
        else:
            self.s.mutes.discard((phone, target))

    def mutes_in(self, fid: str) -> Set[Tuple[str, str]]:
        return {(p, t) for p, t in self.s.mutes if (fid, p) in self.s.members}

    def clear_mutes_between(self, phone: str, others: List[str]) -> None:
        group = set(others)
        self.s.mutes = {(p, t) for p, t in self.s.mutes if not ((p == phone and t in group) or (t == phone and p in group))}

    def set_history_grant(self, owner: str, viewer: str, allowed: bool) -> None:
        if allowed:
            self.s.history_grants.add((owner, viewer))
        else:
            self.s.history_grants.discard((owner, viewer))

    def history_grants_of(self, phone: str) -> Set[Tuple[str, str]]:
        return {pair for pair in self.s.history_grants if phone in pair}

    def clear_history_grants(self, phone: str) -> None:
        self.s.history_grants = {pair for pair in self.s.history_grants if phone not in pair}

    def save_code(self, hashed: str, phone: str, expires_at: int) -> None:
        now = time.time()
        self.s.codes = {k: c for k, c in self.s.codes.items() if c["expires_at"] > now}
        self.s.codes[hashed] = {"phone": phone, "expires_at": expires_at, "used": False}

    def code_owner(self, hashed: str) -> Optional[str]:
        code = self.s.codes.get(hashed)
        return code["phone"] if code and not code["used"] else None

    def use_code(self, hashed: str) -> None:
        self.s.codes[hashed]["used"] = True


class MemoryFamilyStore:
    def __init__(self, name_of: Callable[[str], Optional[str]]):
        self.families: Dict[str, Dict[str, Any]] = {}
        self.members: Dict[Tuple[str, str], Dict[str, Any]] = {}
        self.mutes: Set[Tuple[str, str]] = set()
        self.history_grants: Set[Tuple[str, str]] = set()
        self.codes: Dict[str, Dict[str, Any]] = {}
        self.name_of = name_of
        self._lock = threading.RLock()

    @contextmanager
    def tx(self) -> Iterator[_MemoryTx]:
        with self._lock:
            yield _MemoryTx(self)


class _PgTx:
    def __init__(self, cur: Any):
        self.cur = cur
        self.contacts: Dict[str, Optional[Contact]] = {}

    def _one(self, sql: str, args: tuple) -> Optional[Dict[str, Any]]:
        self.cur.execute(sql, args)
        return self.cur.fetchone()

    def _all(self, sql: str, args: tuple) -> List[Dict[str, Any]]:
        self.cur.execute(sql, args)
        return list(self.cur.fetchall())

    def _uid(self, phone: str) -> str:
        return SupabasePgStore._ensure_user_id(self.cur, phone)

    def active_family_of(self, phone: str) -> Optional[str]:
        row = self._one(
            """
            SELECT fm.family_id::text AS id FROM family_members fm JOIN users u ON u.id = fm.user_id
            WHERE u.phone = %s AND fm.status = 'active' LIMIT 1;
            """,
            (phone,),
        )
        return row["id"] if row else None

    def family_owner(self, fid: str) -> Optional[str]:
        row = self._one("SELECT u.phone FROM families f JOIN users u ON u.id = f.owner_id WHERE f.id = %s::uuid;", (fid,))
        return row["phone"] if row else None

    def members_of(self, fid: str) -> List[Dict[str, Any]]:
        return self._all(
            """
            SELECT u.phone, u.full_name, fm.status, iu.phone AS invited_by,
                   fm.created_at::text AS created_at, fm.joined_at::text AS joined_at
            FROM family_members fm
            JOIN users u ON u.id = fm.user_id
            LEFT JOIN users iu ON iu.id = fm.invited_by
            WHERE fm.family_id = %s::uuid
            ORDER BY fm.joined_at ASC NULLS LAST, fm.created_at ASC;
            """,
            (fid,),
        )

    def pending_for(self, phone: str) -> List[Dict[str, Any]]:
        return self._all(
            """
            SELECT fm.family_id::text AS family_id, ou.phone AS owner_phone, ou.full_name AS owner_name,
                   iu.phone AS invited_by_phone, iu.full_name AS invited_by_name,
                   (SELECT COUNT(*) FROM family_members x WHERE x.family_id = fm.family_id AND x.status = 'active')::int AS member_count,
                   fm.created_at::text AS invited_at
            FROM family_members fm
            JOIN users u ON u.id = fm.user_id
            JOIN families f ON f.id = fm.family_id
            JOIN users ou ON ou.id = f.owner_id
            LEFT JOIN users iu ON iu.id = fm.invited_by
            WHERE u.phone = %s AND fm.status = 'pending'
            ORDER BY fm.created_at DESC;
            """,
            (phone,),
        )

    def count_members(self, fid: str) -> int:
        row = self._one("SELECT COUNT(*)::int AS n FROM family_members WHERE family_id = %s::uuid;", (fid,))
        return int(row["n"]) if row else 0

    def create_family(self, owner: str) -> str:
        uid = self._uid(owner)
        row = self._one("INSERT INTO families (owner_id) VALUES (%s::uuid) RETURNING id::text AS id;", (uid,))
        fid = row["id"]
        self.cur.execute(
            "INSERT INTO family_members (family_id, user_id, status, joined_at) VALUES (%s::uuid, %s::uuid, 'active', CURRENT_TIMESTAMP);",
            (fid, uid),
        )
        return fid

    def add_pending(self, fid: str, phone: str, invited_by: str) -> None:
        self.cur.execute(
            "INSERT INTO family_members (family_id, user_id, status, invited_by) VALUES (%s::uuid, %s::uuid, 'pending', %s::uuid);",
            (fid, self._uid(phone), self._uid(invited_by)),
        )

    def member_status(self, fid: str, phone: str) -> Optional[str]:
        row = self._one(
            """
            SELECT fm.status FROM family_members fm JOIN users u ON u.id = fm.user_id
            WHERE fm.family_id = %s::uuid AND u.phone = %s;
            """,
            (fid, phone),
        )
        return row["status"] if row else None

    def activate(self, fid: str, phone: str) -> None:
        self.cur.execute(
            """
            UPDATE family_members SET status = 'active', joined_at = CURRENT_TIMESTAMP
            WHERE family_id = %s::uuid AND user_id = (SELECT id FROM users WHERE phone = %s);
            """,
            (fid, phone),
        )

    def delete_member(self, fid: str, phone: str) -> bool:
        row = self._one(
            """
            DELETE FROM family_members WHERE family_id = %s::uuid AND user_id = (SELECT id FROM users WHERE phone = %s)
            RETURNING 1 AS ok;
            """,
            (fid, phone),
        )
        return row is not None

    def delete_pending_except(self, phone: str, keep_fid: str) -> None:
        self.cur.execute(
            """
            DELETE FROM family_members
            WHERE user_id = (SELECT id FROM users WHERE phone = %s) AND status = 'pending' AND family_id <> %s::uuid;
            """,
            (phone, keep_fid),
        )

    def set_owner(self, fid: str, phone: str) -> None:
        self.cur.execute(
            "UPDATE families SET owner_id = (SELECT id FROM users WHERE phone = %s) WHERE id = %s::uuid;",
            (phone, fid),
        )

    def delete_family(self, fid: str) -> None:
        self.cur.execute("DELETE FROM families WHERE id = %s::uuid;", (fid,))

    def set_mute(self, phone: str, target: str, muted: bool) -> None:
        if muted:
            self.cur.execute(
                """
                INSERT INTO family_mutes (user_id, muted_user_id)
                SELECT a.id, b.id FROM users a, users b WHERE a.phone = %s AND b.phone = %s
                ON CONFLICT DO NOTHING;
                """,
                (phone, target),
            )
        else:
            self.cur.execute(
                """
                DELETE FROM family_mutes
                WHERE user_id = (SELECT id FROM users WHERE phone = %s) AND muted_user_id = (SELECT id FROM users WHERE phone = %s);
                """,
                (phone, target),
            )

    def mutes_in(self, fid: str) -> Set[Tuple[str, str]]:
        rows = self._all(
            """
            SELECT a.phone, b.phone AS muted_phone
            FROM family_mutes m
            JOIN family_members fm ON fm.user_id = m.user_id
            JOIN users a ON a.id = m.user_id
            JOIN users b ON b.id = m.muted_user_id
            WHERE fm.family_id = %s::uuid;
            """,
            (fid,),
        )
        return {(r["phone"], r["muted_phone"]) for r in rows}

    def clear_mutes_between(self, phone: str, others: List[str]) -> None:
        if not others:
            return
        self.cur.execute(
            """
            DELETE FROM family_mutes m USING users a, users b
            WHERE a.id = m.user_id AND b.id = m.muted_user_id
              AND ((a.phone = %s AND b.phone = ANY(%s)) OR (b.phone = %s AND a.phone = ANY(%s)));
            """,
            (phone, others, phone, others),
        )

    def set_history_grant(self, owner: str, viewer: str, allowed: bool) -> None:
        if allowed:
            self.cur.execute(
                """
                INSERT INTO family_history_grants (user_id, viewer_id)
                SELECT a.id, b.id FROM users a, users b WHERE a.phone = %s AND b.phone = %s
                ON CONFLICT DO NOTHING;
                """,
                (owner, viewer),
            )
        else:
            self.cur.execute(
                """
                DELETE FROM family_history_grants
                WHERE user_id = (SELECT id FROM users WHERE phone = %s) AND viewer_id = (SELECT id FROM users WHERE phone = %s);
                """,
                (owner, viewer),
            )

    @contextmanager
    def _if_table_exists(self) -> Iterator[None]:
        """Nothing was ever shared on a database that has not run 06-family.sql."""
        try:
            with self.cur.connection.transaction():
                yield
        except psycopg.errors.UndefinedTable:
            pass

    def history_grants_of(self, phone: str) -> Set[Tuple[str, str]]:
        rows: List[Dict[str, Any]] = []
        with self._if_table_exists():
            rows = self._all(
                """
                SELECT a.phone, b.phone AS viewer_phone
                FROM family_history_grants g
                JOIN users a ON a.id = g.user_id
                JOIN users b ON b.id = g.viewer_id
                WHERE a.phone = %s OR b.phone = %s;
                """,
                (phone, phone),
            )
        return {(r["phone"], r["viewer_phone"]) for r in rows}

    def clear_history_grants(self, phone: str) -> None:
        with self._if_table_exists():
            self.cur.execute(
                """
                DELETE FROM family_history_grants g USING users u
                WHERE u.phone = %s AND u.id IN (g.user_id, g.viewer_id);
                """,
                (phone,),
            )

    def save_code(self, hashed: str, phone: str, expires_at: int) -> None:
        uid = self._uid(phone)
        self.cur.execute("DELETE FROM family_invite_codes WHERE user_id = %s::uuid AND expires_at <= CURRENT_TIMESTAMP;", (uid,))
        self.cur.execute(
            "INSERT INTO family_invite_codes (code_hash, user_id, expires_at) VALUES (%s, %s::uuid, to_timestamp(%s));",
            (hashed, uid, expires_at),
        )

    def code_owner(self, hashed: str) -> Optional[str]:
        row = self._one(
            """
            SELECT u.phone FROM family_invite_codes c JOIN users u ON u.id = c.user_id
            WHERE c.code_hash = %s AND c.used_at IS NULL FOR UPDATE OF c;
            """,
            (hashed,),
        )
        return row["phone"] if row else None

    def use_code(self, hashed: str) -> None:
        self.cur.execute("UPDATE family_invite_codes SET used_at = CURRENT_TIMESTAMP WHERE code_hash = %s;", (hashed,))


class PgFamilyStore:
    def __init__(self, dsn: str):
        self.dsn = dsn

    @contextmanager
    def tx(self) -> Iterator[_PgTx]:
        try:
            with PgConnectionPool.connection(self.dsn, row_factory=dict_row, max_idle=settings.PG_POOL_MAX_IDLE) as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        yield _PgTx(cur)
        except FamilyError:
            raise
        except (psycopg.errors.UndefinedTable, psycopg.errors.UndefinedColumn):
            raise FamilyError(503, "FAMILY_FEATURE_NOT_READY", "Máy chủ chưa mở chức năng này, hãy thử lại sau")
        except psycopg.errors.UniqueViolation:
            raise FamilyError(409, "FAMILY_CONFLICT", "Thành viên này vừa thay đổi gia đình, hãy tải lại rồi thử lần nữa")
        except psycopg.Error:
            raise FamilyError(503, "FAMILY_STORE_UNAVAILABLE", "Chưa kết nối được dữ liệu gia đình, hãy thử lại sau")


class FamilyService:
    MAX_REMEMBERED = 5000

    def __init__(self, memory: MemoryFamilyStore):
        self.memory = memory
        self._lock = threading.Lock()
        self._contacts: "OrderedDict[str, Contact]" = OrderedDict()
        self._edits = 0
        self.recent_invites: Dict[str, List[float]] = {}

    def store(self) -> Any:
        dsn = SupabasePgStore.dsn()
        if dsn and psycopg is not None:
            return PgFamilyStore(dsn)
        return self.memory

    @contextmanager
    def _tx(self, editing: bool = False) -> Iterator[Any]:
        edits = self._edits
        with self.store().tx() as t:
            yield t
        with self._lock:
            unchanged = edits == self._edits
            self._edits += editing
            if not unchanged and not editing:
                return
            for phone, contact in t.contacts.items():
                self._contacts.pop(phone, None)
                if contact and unchanged:
                    self._contacts[phone] = contact
            while len(self._contacts) > self.MAX_REMEMBERED:
                self._contacts.popitem(last=False)

    @staticmethod
    def _note_contacts(t: Any, members: List[Dict[str, Any]], mutes: Set[Tuple[str, str]]) -> None:
        active = [m for m in members if m["status"] == "active"]
        for sender in active:
            others = [m["phone"] for m in active if m["phone"] != sender["phone"] and (m["phone"], sender["phone"]) not in mutes]
            t.contacts[sender["phone"]] = (others, _clean_name(sender.get("full_name")))

    def view(self, me: str) -> Dict[str, Any]:
        with self._tx() as t:
            fid = t.active_family_of(me)
            invites = [dict(r, owner_name=_clean_name(r.get("owner_name")), invited_by_name=_clean_name(r.get("invited_by_name"))) for r in t.pending_for(me)]
            if not fid:
                t.contacts[me] = None
                return {"phone": me, "family": None, "invites": invites}
            owner = t.family_owner(fid)
            mutes = t.mutes_in(fid)
            shared = t.history_grants_of(me)
            rows = t.members_of(fid)
            self._note_contacts(t, rows, mutes)
            members = [
                {
                    "phone": m["phone"],
                    "full_name": _clean_name(m.get("full_name")),
                    "status": m["status"],
                    "is_owner": m["phone"] == owner,
                    "is_me": m["phone"] == me,
                    "muted": (me, m["phone"]) in mutes,
                    "can_view_my_history": (me, m["phone"]) in shared,
                    "shares_history_with_me": (m["phone"], me) in shared,
                    "joined_at": m.get("joined_at"),
                    "invited_at": m.get("created_at"),
                }
                for m in rows
            ]
            return {
                "phone": me,
                "family": {"id": fid, "owner_phone": owner, "is_owner": owner == me, "members": members},
                "invites": invites,
            }

    @staticmethod
    def _add_invite(t: Any, me: str, target: str) -> Dict[str, Any]:
        if me == target:
            raise FamilyError(400, "CANNOT_INVITE_SELF", "Không thể tự mời chính mình")
        fid = t.active_family_of(me)
        if fid and t.family_owner(fid) != me:
            raise FamilyError(403, "FAMILY_OWNER_ONLY", "Chỉ người tạo gia đình mới mời được thành viên mới")
        if fid:
            status = t.member_status(fid, target)
            if status == "active":
                raise FamilyError(409, "ALREADY_MEMBER", "Người này đã ở trong gia đình")
            if status == "pending":
                raise FamilyError(409, "ALREADY_INVITED", "Đã gửi lời mời cho người này, đang chờ đồng ý")
            if t.count_members(fid) >= FAMILY_MAX_MEMBERS:
                raise FamilyError(409, "FAMILY_FULL", f"Gia đình đã đủ {FAMILY_MAX_MEMBERS} người")
        if t.active_family_of(target):
            raise FamilyError(409, "IN_OTHER_FAMILY", "Người này đang ở một gia đình khác, cần rời gia đình đó trước")
        created = fid is None
        if created:
            fid = t.create_family(me)
        t.add_pending(fid, target, me)
        return {"family_id": fid, "created": created, "member_phone": target}

    @contextmanager
    def _counted_invite(self, me: str) -> Iterator[None]:
        """An hourly limit for each sender. An invitation that fails does not count."""
        with self._lock:
            now = time.monotonic()
            recent = [sent for sent in self.recent_invites.get(me, []) if now - sent < 3600]
            if len(recent) >= INVITES_PER_HOUR:
                raise FamilyError(429, "TOO_MANY_INVITES", "Bạn đã gửi quá nhiều lời mời, hãy thử lại sau một giờ")
            self.recent_invites[me] = recent + [now]
        try:
            yield
        except BaseException:
            with self._lock:
                self.recent_invites[me].remove(now)
            raise

    def invite(self, me: str, target: str) -> Dict[str, Any]:
        with self._counted_invite(me), self.store().tx() as t:
            return self._add_invite(t, me, target)

    def my_code(self, me: str) -> Dict[str, Any]:
        code, expires_at, rows = new_code_with_qr()
        with self.store().tx() as t:
            t.save_code(code_hash(code), me, expires_at)
        return {
            "code": code,
            "qr": rows,
            "expires_in_sec": CODE_TTL_SEC,
            "expires_at": datetime.fromtimestamp(expires_at, timezone.utc).isoformat(),
        }

    def invite_by_code(self, me: str, raw_code: str) -> Dict[str, Any]:
        try:
            hashed = code_hash(check_code(raw_code))
        except InvalidCode:
            raise FamilyError(400, "INVITE_CODE_INVALID", "Đây không phải mã mời gia đình của SmartGuard")
        except ExpiredCode:
            raise FamilyError(410, "INVITE_CODE_EXPIRED", "Mã đã hết hạn, hãy nhờ người thân tạo mã mới")
        with self._counted_invite(me), self.store().tx() as t:
            target = t.code_owner(hashed)
            if target is None:
                raise FamilyError(409, "INVITE_CODE_USED", "Mã này không dùng được nữa, hãy nhờ người thân tạo mã mới")
            if target == me:
                raise FamilyError(400, "CANNOT_INVITE_SELF", "Đây là mã của chính bạn, hãy đưa cho người thân quét")
            result = self._add_invite(t, me, target)
            t.use_code(hashed)
            return result

    def name_of(self, phone: str) -> Optional[str]:
        known = self.memory.name_of(phone) or (SupabasePgStore.get_user_by_phone(phone) or {}).get("full_name")
        return _clean_name(known)

    def share_history(self, me: str, viewer: str, allowed: bool) -> Dict[str, Any]:
        if me == viewer:
            raise FamilyError(400, "CANNOT_SHARE_WITH_SELF", "Bạn luôn xem được lịch sử của chính mình")
        with self.store().tx() as t:
            fid = t.active_family_of(me)
            if not fid or t.member_status(fid, viewer) != "active":
                raise FamilyError(404, "MEMBER_NOT_FOUND", "Người này không ở trong gia đình")
            t.set_history_grant(me, viewer, allowed)
            return {"member_phone": viewer, "can_view_my_history": allowed}

    def require_shared_history(self, viewer: str, owner: str) -> Dict[str, Any]:
        with self.store().tx() as t:
            fid = t.active_family_of(viewer)
            if fid and t.member_status(fid, owner) == "active" and (owner, viewer) in t.history_grants_of(viewer):
                return {}
        raise FamilyError(403, "HISTORY_NOT_SHARED", "Người này chưa cho bạn xem lịch sử cảnh báo")

    def respond(self, me: str, fid: str, accept: bool) -> Dict[str, Any]:
        try:
            fid = str(uuid.UUID(fid))
        except (ValueError, AttributeError, TypeError):
            raise FamilyError(404, "INVITE_NOT_FOUND", "Không tìm thấy lời mời")
        with self._tx(editing=True) as t:
            if t.member_status(fid, me) != "pending":
                raise FamilyError(404, "INVITE_NOT_FOUND", "Không tìm thấy lời mời")
            if not accept:
                t.delete_member(fid, me)
                return {"family_id": fid, "joined": False}
            if t.active_family_of(me):
                raise FamilyError(409, "IN_OTHER_FAMILY", "Bạn đang ở một gia đình khác, hãy rời gia đình đó trước")
            t.activate(fid, me)
            t.delete_pending_except(me, fid)
            self._note_contacts(t, t.members_of(fid), t.mutes_in(fid))
            return {"family_id": fid, "joined": True}

    def leave(self, me: str) -> Dict[str, Any]:
        with self._tx(editing=True) as t:
            fid = t.active_family_of(me)
            if not fid:
                raise FamilyError(404, "NOT_IN_FAMILY", "Bạn chưa ở trong gia đình nào")
            members = t.members_of(fid)
            others = [m["phone"] for m in members if m["phone"] != me]
            t.contacts[me] = None
            t.clear_mutes_between(me, others)
            t.clear_history_grants(me)
            new_owner = None
            if t.family_owner(fid) == me:
                heirs = [m["phone"] for m in members if m["phone"] != me and m["status"] == "active"]
                if not heirs:
                    t.delete_family(fid)
                    return {"family_id": fid, "dissolved": True, "new_owner_phone": None}
                new_owner = heirs[0]
                t.set_owner(fid, new_owner)
            t.delete_member(fid, me)
            self._note_contacts(t, t.members_of(fid), t.mutes_in(fid))
            return {"family_id": fid, "dissolved": False, "new_owner_phone": new_owner}

    def remove(self, me: str, target: str) -> Dict[str, Any]:
        if me == target:
            raise FamilyError(400, "USE_LEAVE", "Muốn ra khỏi gia đình thì dùng chức năng rời gia đình")
        with self._tx(editing=True) as t:
            fid = t.active_family_of(me)
            if not fid:
                raise FamilyError(404, "NOT_IN_FAMILY", "Bạn chưa ở trong gia đình nào")
            if t.family_owner(fid) != me:
                raise FamilyError(403, "FAMILY_OWNER_ONLY", "Chỉ người tạo gia đình mới mời được thành viên ra khỏi gia đình")
            status = t.member_status(fid, target)
            if status is None:
                raise FamilyError(404, "MEMBER_NOT_FOUND", "Người này không ở trong gia đình")
            if status == "active":
                t.clear_mutes_between(target, [m["phone"] for m in t.members_of(fid) if m["phone"] != target])
                t.clear_history_grants(target)
            t.delete_member(fid, target)
            if status == "active":
                t.contacts[target] = None
                self._note_contacts(t, t.members_of(fid), t.mutes_in(fid))
            return {"family_id": fid, "removed": target, "was_pending": status == "pending"}

    def mute(self, me: str, target: str, muted: bool) -> Dict[str, Any]:
        if me == target:
            raise FamilyError(400, "CANNOT_MUTE_SELF", "Không thể tắt thông báo của chính mình")
        with self._tx(editing=True) as t:
            fid = t.active_family_of(me)
            if not fid or t.member_status(fid, target) != "active":
                raise FamilyError(404, "MEMBER_NOT_FOUND", "Người này không ở trong gia đình")
            t.set_mute(me, target, muted)
            self._note_contacts(t, t.members_of(fid), t.mutes_in(fid))
            return {"member_phone": target, "muted": muted}

    def recipients(self, sender: str) -> List[str]:
        return self.sos_contacts(sender)[0]

    def sos_contacts(self, sender: str) -> Contact:
        try:
            with self._tx() as t:
                fid = t.active_family_of(sender)
                t.contacts[sender] = None
                if fid:
                    self._note_contacts(t, t.members_of(fid), t.mutes_in(fid))
                return t.contacts[sender] or ([], None)
        except FamilyError:
            with self._lock:
                return self._contacts.get(sender, ([], None))


def _memory_name(phone: str) -> Optional[str]:
    from backend.app.api.v1.endpoints.auth import USER_STORE

    return (USER_STORE.get(phone) or {}).get("full_name")


family_service = FamilyService(MemoryFamilyStore(_memory_name))
