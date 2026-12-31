import ipaddress
import re
import socket
import ssl
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as LookupTimeout
from dataclasses import dataclass
from typing import List, Optional, Tuple

MAX_HEADER_BYTES = 16384
REDIRECT_CODES = frozenset({301, 302, 303, 307, 308})

_V4_NOT_PUBLIC = tuple(
    ipaddress.ip_network(net) for net in ("192.0.0.0/24", "192.88.99.0/24", "168.63.129.16/32")
)
_V6_PUBLIC = ipaddress.ip_network("2000::/3")
_V6_NOT_PUBLIC = tuple(
    ipaddress.ip_network(net) for net in ("2001::/23", "2001:db8::/32", "2002::/16", "3fff::/20")
)
_NAME_NOT_FOUND = {socket.EAI_NONAME, getattr(socket, "EAI_NODATA", socket.EAI_NONAME)}
_LOOKUPS = ThreadPoolExecutor(max_workers=8, thread_name_prefix="sg-dns")
_TLS = ssl.create_default_context()


class Unreachable(Exception):
    """No answer from the site, or an answer that cannot be read."""


class NameNotFound(Unreachable):
    """The domain name does not exist."""


class LookupFailed(Unreachable):
    """The name server gave no answer, so nothing is known about the site."""


class NoAnswer(Unreachable):
    """The name exists but nothing accepts a connection."""


class BlockedAddress(Exception):
    """The site is not on the public internet."""


@dataclass(frozen=True)
class Reply:
    status: int
    location: Optional[str]


def is_public_address(raw: str) -> bool:
    try:
        ip = ipaddress.ip_address(raw.split("%", 1)[0])
    except ValueError:
        return False
    if ip.version == 4:
        special = ip.is_multicast or ip.is_reserved or any(ip in net for net in _V4_NOT_PUBLIC)
        return ip.is_global and not special
    # Only plain public IPv6: every form that carries an IPv4 address inside is refused.
    return ip in _V6_PUBLIC and not any(ip in net for net in _V6_NOT_PUBLIC)


def _lookup(host: str, port: int) -> List[str]:
    return [item[4][0] for item in socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)]


def _dial(address: str, port: int, timeout: float) -> socket.socket:
    return socket.create_connection((address, port), timeout=timeout)


def _time_left(deadline: float) -> float:
    left = deadline - time.monotonic()
    if left <= 0:
        raise Unreachable("no time left")
    return left


def split_target(url: str) -> Tuple[str, str, int, str]:
    try:
        parts = urllib.parse.urlsplit(url)
        host, port = parts.hostname or "", parts.port
        if not host.isascii():
            host = host.encode("idna").decode("ascii")
    except (ValueError, UnicodeError) as exc:
        raise Unreachable("unreadable address") from exc
    scheme = parts.scheme.lower()
    if scheme not in ("http", "https") or not host or parts.username or parts.password:
        raise Unreachable("not a web address")
    usual_port = 443 if scheme == "https" else 80
    path = urllib.parse.quote(parts.path or "/", safe="/%:@!$&'()*+,;=~-._")
    query = urllib.parse.quote(parts.query, safe="/%:@!$&'()*+,;=~-._?")
    return scheme, host.rstrip("."), port or usual_port, f"{path}?{query}" if query else path


def resolve_public(host: str, port: int, deadline: float) -> List[str]:
    left = deadline - time.monotonic()
    if left <= 0:
        raise LookupFailed("no time left")
    job = _LOOKUPS.submit(_lookup, host, port)
    try:
        addresses = job.result(timeout=left)
    except LookupTimeout as exc:
        job.cancel()
        raise LookupFailed("name lookup took too long") from exc
    except socket.gaierror as exc:
        raise (NameNotFound if exc.errno in _NAME_NOT_FOUND else LookupFailed)("name lookup failed") from exc
    except (OSError, UnicodeError) as exc:
        raise LookupFailed("name lookup failed") from exc
    if not addresses:
        raise NameNotFound("no address")
    if not all(is_public_address(address) for address in addresses):
        raise BlockedAddress(host)
    return addresses


def _connect(addresses: List[str], port: int, deadline: float) -> socket.socket:
    # Connects to the addresses that were checked, never to the name, so a second lookup cannot change them.
    failure: Optional[Exception] = None
    for index, address in enumerate(addresses):
        left = deadline - time.monotonic()
        if left <= 0:
            break
        try:
            return _dial(address, port, left / (len(addresses) - index))
        except OSError as exc:
            failure = exc
    raise NoAnswer("no connection") from failure


def _parse_reply(raw: bytes) -> Reply:
    lines = raw.split(b"\r\n")
    status = re.match(rb"HTTP/\d(?:\.\d)? (\d{3})(?: |$)", lines[0])
    if status is None:
        raise Unreachable("not a web server")
    location = None
    for line in lines[1:]:
        name, _, value = line.partition(b":")
        if name.strip().lower() == b"location":
            text = value.strip().decode("utf-8", errors="replace")
            location = text if text and text.isprintable() else None
            break
    return Reply(status=int(status.group(1)), location=location)


def _exchange(method: str, scheme: str, host: str, port: int, target: str, addresses: List[str], deadline: float) -> Reply:
    conn = _connect(addresses, port, deadline)
    try:
        if scheme == "https":
            conn.settimeout(_time_left(deadline))
            conn = _TLS.wrap_socket(conn, server_hostname=host)
        request = (
            f"{method} {target} HTTP/1.1\r\nHost: {host}\r\n"
            "User-Agent: Mozilla/5.0 (compatible; SmartGuard link check)\r\n"
            "Accept: */*\r\nConnection: close\r\n\r\n"
        )
        conn.settimeout(_time_left(deadline))
        conn.sendall(request.encode("ascii"))
        received = b""
        while b"\r\n\r\n" not in received:
            if len(received) > MAX_HEADER_BYTES:
                raise Unreachable("headers too long")
            conn.settimeout(_time_left(deadline))
            chunk = conn.recv(1024)
            if not chunk:
                break
            received += chunk
        return _parse_reply(received.split(b"\r\n\r\n", 1)[0])
    except (OSError, UnicodeError) as exc:
        raise Unreachable("connection failed") from exc
    finally:
        conn.close()


def read_headers(url: str, deadline: float) -> Reply:
    """Asks a public web server for its response headers. The page itself is never downloaded."""
    scheme, host, port, target = split_target(url)
    if port != (443 if scheme == "https" else 80):
        raise BlockedAddress(host)
    addresses = resolve_public(host, port, deadline)
    reply = _exchange("HEAD", scheme, host, port, target, addresses, deadline)
    if reply.status in (405, 501):
        reply = _exchange("GET", scheme, host, port, target, addresses, deadline)
    return reply
