from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime, timezone
import json
import os
import queue
import selectors
import socket
import ssl
import threading
import time
import urllib.parse
import uuid
from typing import Any, Callable, Dict, Iterator, List, Optional, Tuple

try:
    import psycopg
    from psycopg.conninfo import conninfo_to_dict
    from psycopg.rows import tuple_row
except ImportError:
    psycopg = None


class _RespRedisClient:

    def __init__(self, redis_url: str, timeout_sec: float = 0.6):
        parsed = urllib.parse.urlsplit(redis_url)
        self.use_tls = parsed.scheme == "rediss"
        self.host = parsed.hostname or "localhost"
        self.port = parsed.port or 6379
        self.username = urllib.parse.unquote(parsed.username) if parsed.username else None
        self.password = urllib.parse.unquote(parsed.password) if parsed.password else None
        path_db = (parsed.path or "").strip("/")
        self.db = int(path_db) if path_db.isdigit() else 0
        self.timeout_sec = timeout_sec

    @staticmethod
    def _encode_cmd(*parts: str) -> bytes:
        chunks = [f"*{len(parts)}\r\n".encode("utf-8")]
        for part in parts:
            raw = part.encode("utf-8")
            chunks.append(f"${len(raw)}\r\n".encode("utf-8"))
            chunks.append(raw + b"\r\n")
        return b"".join(chunks)

    @staticmethod
    def _read_line(sock_file: Any) -> bytes:
        line = sock_file.readline()
        if not line:
            raise ConnectionError("Redis connection closed")
        return line.rstrip(b"\r\n")

    def _read_reply(self, sock_file: Any) -> Any:
        header = self._read_line(sock_file)
        prefix = header[:1]
        payload = header[1:]
        if prefix == b"+":
            return payload.decode("utf-8", errors="replace")
        if prefix == b"-":
            raise RuntimeError(payload.decode("utf-8", errors="replace"))
        if prefix == b":":
            return int(payload)
        if prefix == b"$":
            length = int(payload)
            if length < 0:
                return None
            data = sock_file.read(length)
            sock_file.read(2)
            return data.decode("utf-8", errors="replace")
        return None

    def execute(self, *parts: str) -> Any:
        raw_sock = socket.create_connection((self.host, self.port), timeout=self.timeout_sec)
        conn_sock: Any = raw_sock
        if self.use_tls:
            ctx = ssl.create_default_context()
            conn_sock = ctx.wrap_socket(raw_sock, server_hostname=self.host)
        try:
            sock_file = conn_sock.makefile("rwb")
            if self.password:
                if self.username:
                    sock_file.write(self._encode_cmd("AUTH", self.username, self.password))
                else:
                    sock_file.write(self._encode_cmd("AUTH", self.password))
                sock_file.flush()
                self._read_reply(sock_file)
            if self.db:
                sock_file.write(self._encode_cmd("SELECT", str(self.db)))
                sock_file.flush()
                self._read_reply(sock_file)
            sock_file.write(self._encode_cmd(*parts))
            sock_file.flush()
            return self._read_reply(sock_file)
        finally:
            try:
                conn_sock.close()
            except Exception:
                pass


class HotLookupCache:

    MAX_ENTRIES = 4096
    DEFAULT_TTL_SEC = 180

    _lock = threading.Lock()
    _store: "OrderedDict[str, Tuple[float, str]]" = OrderedDict()
    _hits = 0
    _misses = 0
    _invalidations = 0
    _redis_client: Optional[_RespRedisClient] = None
    _redis_checked_url: Optional[str] = None

    @classmethod
    def _get_redis(cls) -> Optional[_RespRedisClient]:
        if os.getenv("PYTEST_CURRENT_TEST"):
            return None
        from backend.app.core.config import settings

        url = (settings.REDIS_URL or os.getenv("REDIS_URL", "")).strip()
        if not url:
            return None
        if cls._redis_checked_url != url:
            cls._redis_checked_url = url
            try:
                cls._redis_client = _RespRedisClient(url)
            except Exception:
                cls._redis_client = None
        return cls._redis_client

    @classmethod
    def get(cls, key: str) -> Tuple[bool, Any]:
        now = time.monotonic()
        with cls._lock:
            item = cls._store.get(key)
            if item is not None:
                exp, raw_json = item
                if exp > now:
                    cls._store.move_to_end(key)
                    cls._hits += 1
                    return True, json.loads(raw_json)
                cls._store.pop(key, None)

        redis_cli = cls._get_redis()
        if redis_cli is not None:
            try:
                remote_val = redis_cli.execute("GET", f"sg:{key}")
                if remote_val is not None:
                    parsed = json.loads(remote_val)
                    with cls._lock:
                        cls._store[key] = (now + 60.0, remote_val)
                        cls._hits += 1
                    return True, parsed
            except Exception:
                pass

        with cls._lock:
            cls._misses += 1
        return False, None

    @classmethod
    def set(cls, key: str, value: Any, ttl_sec: int = DEFAULT_TTL_SEC) -> None:
        serialized = json.dumps(value, ensure_ascii=False)
        exp = time.monotonic() + max(1, int(ttl_sec))
        with cls._lock:
            cls._store[key] = (exp, serialized)
            cls._store.move_to_end(key)
            while len(cls._store) > cls.MAX_ENTRIES:
                cls._store.popitem(last=False)

        redis_cli = cls._get_redis()
        if redis_cli is not None:
            try:
                redis_cli.execute("SETEX", f"sg:{key}", str(max(1, int(ttl_sec))), serialized)
            except Exception:
                pass

    @classmethod
    def invalidate(cls, *keys: str) -> None:
        redis_cli = cls._get_redis()
        with cls._lock:
            for k in keys:
                if cls._store.pop(k, None) is not None:
                    cls._invalidations += 1
        if redis_cli is not None:
            for k in keys:
                try:
                    redis_cli.execute("DEL", f"sg:{k}")
                except Exception:
                    pass

    @classmethod
    def invalidate_prefix(cls, prefix: str) -> int:
        removed = 0
        with cls._lock:
            matching = [k for k in cls._store if k.startswith(prefix)]
            for k in matching:
                cls._store.pop(k, None)
                removed += 1
            cls._invalidations += removed
        return removed

    @classmethod
    def clear(cls) -> None:
        with cls._lock:
            cls._store.clear()

    @classmethod
    def stats(cls) -> Dict[str, Any]:
        with cls._lock:
            total = cls._hits + cls._misses
            hit_rate = round((cls._hits / float(total)) * 100.0, 2) if total > 0 else 0.0
            entries = len(cls._store)
            hits = cls._hits
            misses = cls._misses
            inv = cls._invalidations
        return {
            "backend": "redis+memory_l1" if cls._get_redis() is not None else "memory_lru_ttl",
            "active_entries": entries,
            "max_entries": cls.MAX_ENTRIES,
            "hits": hits,
            "misses": misses,
            "hit_rate_pct": hit_rate,
            "invalidations": inv,
        }


class _BoundedConnection(psycopg.Connection if psycopg is not None else object):

    def wait(self, gen: Any, interval: float = 0.1, timeout: Optional[float] = None) -> Any:
        try:
            result = super().wait(gen, interval, PgConnectionPool.TIMEOUT_SEC if timeout is None else timeout)
        except psycopg.OperationalError:
            PgConnectionPool.note_failure()
            self.close()
            raise
        PgConnectionPool._failed_at = None
        return result


class PgConnectionPool:

    TIMEOUT_SEC = 8
    MIN_CONNECT_SEC = 2
    MAX_IDLE_SEC = 60.0
    FAILURE_MEMORY_SEC = 5.0

    _pool_lock = threading.Lock()
    _idle_queues: Dict[str, "queue.LifoQueue[Any]"] = {}
    _created_count = 0
    _reused_count = 0
    _failed_at: Optional[float] = None
    _local = threading.local()

    @classmethod
    def note_failure(cls) -> None:
        cls._failed_at = time.monotonic()

    @classmethod
    def recently_failed(cls) -> bool:
        failed_at = cls._failed_at
        return failed_at is not None and time.monotonic() - failed_at < cls.FAILURE_MEMORY_SEC

    @classmethod
    @contextmanager
    def give_up_after(cls, seconds: float) -> Iterator[None]:
        """In this thread, open no more connections once the time is up, so callers fall back to memory."""
        cls._local.give_up_at = time.monotonic() + seconds
        try:
            yield
        finally:
            cls._local.give_up_at = None

    @classmethod
    def _check_give_up(cls) -> None:
        give_up_at = getattr(cls._local, "give_up_at", None)
        if give_up_at is not None and time.monotonic() >= give_up_at:
            raise psycopg.OperationalError("no time left for the database")

    @staticmethod
    def _addresses(dsn: str) -> List[Dict[str, str]]:
        params = conninfo_to_dict(dsn)
        host = str(params.get("host") or "")
        if not host or "," in host or host.startswith(("/", "@")) or params.get("hostaddr"):
            return [{}]
        try:
            found = socket.getaddrinfo(host, params.get("port") or 5432, type=socket.SOCK_STREAM)
        except OSError as exc:
            raise psycopg.OperationalError(f"could not resolve the database host: {exc}") from exc
        return [{"hostaddr": item[4][0]} for item in found]

    @classmethod
    def connect(cls, dsn: str, **kwargs: Any) -> Any:
        cls._check_give_up()
        if cls._is_pooler_dsn(dsn):
            kwargs["prepare_threshold"] = None
        # psycopg gives every address of a host its own timeout; the pooler has three, so they share one here.
        deadline = time.monotonic() + cls.TIMEOUT_SEC
        try:
            addresses = cls._addresses(dsn)
            while True:
                address = addresses.pop(0)
                spare = deadline - time.monotonic() - cls.MIN_CONNECT_SEC * len(addresses)
                kwargs["connect_timeout"] = max(cls.MIN_CONNECT_SEC, int(spare + 0.1))
                try:
                    return _BoundedConnection.connect(dsn, **address, **kwargs)
                except psycopg.OperationalError:
                    if not addresses or deadline - time.monotonic() < cls.MIN_CONNECT_SEC:
                        raise
        except psycopg.OperationalError:
            cls.note_failure()
            raise

    @classmethod
    def _still_open(cls, conn: Any) -> bool:
        if conn.closed or conn.broken:
            return False
        # The server never speaks first on an idle connection, so anything to read means it is closing.
        with selectors.DefaultSelector() as selector:
            selector.register(conn.fileno(), selectors.EVENT_READ)
            return not selector.select(0)

    @classmethod
    def _is_pooler_dsn(cls, dsn: str) -> bool:
        lowered = dsn.lower()
        return ":6543" in lowered or "pooler.supabase.com" in lowered or "pgbouncer=true" in lowered

    @classmethod
    def _get_queue(cls, dsn: str, max_idle: int) -> "queue.LifoQueue[Any]":
        with cls._pool_lock:
            q = cls._idle_queues.get(dsn)
            if q is None:
                q = queue.LifoQueue(maxsize=max(1, max_idle))
                cls._idle_queues[dsn] = q
            return q

    @classmethod
    @contextmanager
    def connection(cls, dsn: str, row_factory: Any = None, max_idle: int = 4) -> Iterator[Any]:
        cls._check_give_up()
        q = cls._get_queue(dsn, max_idle=max_idle)
        conn = None
        while True:
            try:
                candidate, idle_since = q.get_nowait()
            except queue.Empty:
                break
            if time.monotonic() - idle_since < cls.MAX_IDLE_SEC and cls._still_open(candidate):
                conn = candidate
                with cls._pool_lock:
                    cls._reused_count += 1
                break
            try:
                candidate.close()
            except Exception:
                pass

        if conn is None:
            conn = cls.connect(dsn, autocommit=True)
            with cls._pool_lock:
                cls._created_count += 1

        healthy = True
        try:
            conn.row_factory = row_factory or tuple_row
            yield conn
        except Exception:
            healthy = False
            raise
        finally:
            if healthy and not getattr(conn, "closed", True) and not getattr(conn, "broken", False):
                try:
                    q.put_nowait((conn, time.monotonic()))
                except queue.Full:
                    try:
                        conn.close()
                    except Exception:
                        pass
            else:
                try:
                    conn.close()
                except Exception:
                    pass

    @classmethod
    def stats(cls) -> Dict[str, Any]:
        with cls._pool_lock:
            idle = sum(q.qsize() for q in cls._idle_queues.values())
            return {
                "idle_connections": idle,
                "created_connections": cls._created_count,
                "reused_connections": cls._reused_count,
            }


class AsyncTaskQueue:

    MAX_WORKERS = 2
    JOB_TTL_SEC = 900

    _executor = ThreadPoolExecutor(max_workers=MAX_WORKERS, thread_name_prefix="sg-worker")
    _lock = threading.Lock()
    _submitted = 0
    _completed = 0
    _failed = 0

    @classmethod
    def fire_and_forget(cls, fn: Callable[..., Any], *args: Any, **kwargs: Any) -> None:
        if os.getenv("PYTEST_CURRENT_TEST"):
            try:
                fn(*args, **kwargs)
            except Exception:
                pass
            return

        def _runner() -> None:
            try:
                fn(*args, **kwargs)
            except Exception:
                pass

        try:
            cls._executor.submit(_runner)
        except Exception:
            pass

    @classmethod
    def submit_job(cls, task_type: str, fn: Callable[[], Dict[str, Any]]) -> Dict[str, Any]:
        job_id = f"job_{uuid.uuid4().hex[:12]}"
        created_at = datetime.now(timezone.utc).isoformat()
        initial_state = {
            "job_id": job_id,
            "task_type": task_type,
            "status": "QUEUED",
            "created_at": created_at,
            "completed_at": None,
            "result": None,
            "error": None,
        }
        HotLookupCache.set(f"job:{job_id}", initial_state, ttl_sec=cls.JOB_TTL_SEC)
        with cls._lock:
            cls._submitted += 1

        def _execute_job() -> None:
            running_state = dict(initial_state, status="RUNNING")
            HotLookupCache.set(f"job:{job_id}", running_state, ttl_sec=cls.JOB_TTL_SEC)
            try:
                output = fn()
                done_state = dict(
                    running_state,
                    status="COMPLETED",
                    completed_at=datetime.now(timezone.utc).isoformat(),
                    result=output,
                )
                HotLookupCache.set(f"job:{job_id}", done_state, ttl_sec=cls.JOB_TTL_SEC)
                with cls._lock:
                    cls._completed += 1
            except Exception as exc:
                err_state = dict(
                    running_state,
                    status="FAILED",
                    completed_at=datetime.now(timezone.utc).isoformat(),
                    error=str(exc)[:300],
                )
                HotLookupCache.set(f"job:{job_id}", err_state, ttl_sec=cls.JOB_TTL_SEC)
                with cls._lock:
                    cls._failed += 1

        if os.getenv("PYTEST_CURRENT_TEST"):
            _execute_job()
        else:
            cls._executor.submit(_execute_job)

        _, latest = HotLookupCache.get(f"job:{job_id}")
        return latest or initial_state

    @classmethod
    def get_job(cls, job_id: str) -> Optional[Dict[str, Any]]:
        hit, payload = HotLookupCache.get(f"job:{job_id}")
        return payload if hit else None

    @classmethod
    def stats(cls) -> Dict[str, Any]:
        with cls._lock:
            return {
                "max_workers": cls.MAX_WORKERS,
                "submitted_jobs": cls._submitted,
                "completed_jobs": cls._completed,
                "failed_jobs": cls._failed,
            }


class RateLimitGuard:

    MAX_TRACKED_CLIENTS = 2048
    WINDOW_SEC = 60.0

    _lock = threading.Lock()
    _buckets: "OrderedDict[str, List[float]]" = OrderedDict()
    _blocked_total = 0

    @classmethod
    def resolve_tier(cls, method: str, path: str) -> Tuple[str, int]:
        p = path.lower()
        if p.startswith("/api/v1/auth/"):
            return "auth", 20
        if method.upper() == "POST" and any(
            p.startswith(prefix)
            for prefix in (
                "/api/v1/reports/submit",
                "/api/v1/disputes/submit",
                "/api/v1/sos/",
                "/api/v1/verify/receipt",
                "/api/v1/verify/audio",
                "/api/v1/verify/jobs",
            )
        ):
            return "mutation_or_ai", 35
        if p.startswith("/api/v1/"):
            return "api_general", 240
        return "health", 600

    @classmethod
    def check_request(
        cls,
        client_ip: str,
        method: str,
        path: str,
        force_enable: bool = False,
        now_ts: Optional[float] = None,
    ) -> Tuple[bool, int, int]:
        tier, limit = cls.resolve_tier(method, path)
        if tier == "health":
            return True, limit, 0
        if os.getenv("PYTEST_CURRENT_TEST") and not force_enable:
            return True, limit, 0

        now = now_ts if now_ts is not None else time.monotonic()
        cutoff = now - cls.WINDOW_SEC
        bucket_key = f"{tier}:{client_ip or 'unknown'}"

        with cls._lock:
            history = cls._buckets.get(bucket_key)
            if history is not None:
                valid = [t for t in history if t > cutoff]
            else:
                valid = []

            if len(valid) >= limit:
                cls._buckets[bucket_key] = valid
                cls._buckets.move_to_end(bucket_key)
                cls._blocked_total += 1
                retry_after = max(1, int(round(cls.WINDOW_SEC - (now - valid[0]))))
                return False, limit, retry_after

            valid.append(now)
            cls._buckets[bucket_key] = valid
            cls._buckets.move_to_end(bucket_key)
            while len(cls._buckets) > cls.MAX_TRACKED_CLIENTS:
                cls._buckets.popitem(last=False)
            return True, limit, 0

    @classmethod
    def reset(cls) -> None:
        with cls._lock:
            cls._buckets.clear()

    @classmethod
    def stats(cls) -> Dict[str, Any]:
        with cls._lock:
            return {
                "tracked_buckets": len(cls._buckets),
                "max_buckets": cls.MAX_TRACKED_CLIENTS,
                "window_sec": cls.WINDOW_SEC,
                "blocked_requests": cls._blocked_total,
            }
