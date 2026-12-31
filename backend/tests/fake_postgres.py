import json
import re
import sqlite3
import uuid
from contextlib import contextmanager
from pathlib import Path

import psycopg

SCHEMA = Path(__file__).resolve().parents[1] / "init-db"
TABLES = (
    "users", "banks", "bank_accounts", "phone_numbers", "social_profiles", "malicious_domains", "incident_categories",
    "scam_reports", "evidence_attachments", "image_hashes", "disputes", "area_alerts",
)


class FakePostgres:
    """Runs the SQL this backend sends on an in-memory SQLite built from the init-db files."""

    def __init__(self, with_report_entities=True):
        self.up = True
        self.db = sqlite3.connect(":memory:", check_same_thread=False, isolation_level=None)
        self.db.create_function("uuid_generate_v4", 0, lambda: str(uuid.uuid4()))
        self.db.create_function("to_regclass", 1, self._regclass)
        self.db.create_function("strpos", 2, lambda text, part: (text or "").find(part) + 1)
        schema = (SCHEMA / "01-init.sql").read_text(encoding="utf-8")
        for table in TABLES:
            self._create(re.search(rf"CREATE TABLE IF NOT EXISTS {table} \(.*?\n\);", schema, re.S).group(0))
        self.db.execute("INSERT INTO banks (bin, code, short_name, name) VALUES ('970499', 'TST', 'Thử', 'Ngân hàng thử')")
        self.db.execute("INSERT INTO users (full_name, phone, hashed_password, role, status) VALUES ('Quản trị', '0900000001', 'x', 'admin', 'active')")
        if with_report_entities:
            self.run_report_entities_sql()

    def run_report_entities_sql(self):
        for statement in (SCHEMA / "03-report-entities.sql").read_text(encoding="utf-8").split(";"):
            statement = re.sub(r"^\s*--.*$", "", statement, flags=re.M).strip()
            if statement.startswith("ALTER TABLE"):
                column = re.search(r"ADD COLUMN IF NOT EXISTS (\w+)", statement).group(1)
                if column not in [row[1] for row in self.db.execute("PRAGMA table_info(scam_reports)")]:
                    self.db.execute(statement.replace("IF NOT EXISTS ", ""))
            elif statement:
                self._create(statement)

    def _create(self, statement):
        statement = re.sub(r"DEFAULT uuid_generate_v4\(\)", "DEFAULT (uuid_generate_v4())", statement)
        statement = re.sub(r" REFERENCES \w+\(\w+\)( ON DELETE (SET NULL|CASCADE|RESTRICT))?", "", statement)
        self.db.execute(statement.replace("~", "GLOB"))

    def _regclass(self, name):
        return name if self.db.execute("SELECT 1 FROM sqlite_master WHERE name = ?", (name,)).fetchone() else None

    def rows(self, sql, *params):
        return [tuple(row) for row in self.db.execute(sql, params)]

    @contextmanager
    def connect(self, dsn=None, row_factory=None, **_):
        if not self.up:
            raise psycopg.OperationalError("connection refused")
        yield _Connection(self.db, row_factory is not None)


class _Connection:
    def __init__(self, db, as_dict):
        self.db = db
        self.as_dict = as_dict

    @contextmanager
    def transaction(self):
        self.db.execute("BEGIN")
        try:
            yield
        except Exception:
            self.db.execute("ROLLBACK")
            raise
        self.db.execute("COMMIT")

    @contextmanager
    def cursor(self):
        yield _Cursor(self)


class _Cursor:
    def __init__(self, connection):
        self.connection = connection
        self.found = []

    def execute(self, sql, params=()):
        assert sql.count("%s") == len(params)
        sql = re.sub(r"= ANY\(%s::uuid\[\]\)", "IN (SELECT value FROM json_each(%s))", sql)
        sql = re.sub(r"::\w+(\[\])?", "", sql).replace("%s", "?")
        params = [json.dumps(value) if isinstance(value, list) else value for value in params]
        try:
            cursor = self.connection.db.execute(sql, params)
        except sqlite3.OperationalError as exc:
            raise psycopg.errors.UndefinedTable(str(exc)) from exc
        rows = cursor.fetchall()
        if self.connection.as_dict:
            names = [column[0] for column in cursor.description or ()]
            rows = [dict(zip(names, row)) for row in rows]
        self.found = rows

    def fetchone(self):
        return self.found.pop(0) if self.found else None

    def fetchall(self):
        found, self.found = self.found, []
        return found
