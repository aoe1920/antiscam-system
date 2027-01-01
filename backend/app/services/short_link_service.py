import time
import urllib.parse
from typing import Optional

from backend.app.core import net_guard


class ShortLinkService:

    MAX_REDIRECTS = 5
    BUDGET_SEC = 3.0
    HOSTS = frozenset(
        {
            "bit.ly",
            "bitly.com",
            "bom.so",
            "buff.ly",
            "cutt.ly",
            "gg.gg",
            "goo.gl",
            "is.gd",
            "j.mp",
            "lnkd.in",
            "ow.ly",
            "rb.gy",
            "rebrand.ly",
            "s.id",
            "shorturl.asia",
            "shorturl.at",
            "t.co",
            "t.ly",
            "tiny.cc",
            "tinyurl.com",
            "v.gd",
        }
    )

    @staticmethod
    def _host(url: str) -> str:
        try:
            host = (urllib.parse.urlsplit(url).hostname or "").rstrip(".")
        except ValueError:
            return ""
        return host[4:] if host.startswith("www.") else host

    @classmethod
    def is_short_link(cls, url: str) -> bool:
        return cls._host(url) in cls.HOSTS and bool(urllib.parse.urlsplit(url).path.strip("/"))

    @classmethod
    def destination(cls, url: str, seconds: Optional[float] = None) -> Optional[str]:
        """The page a short link leads to, or None when it could not be seen."""
        deadline = time.monotonic() + min(cls.BUDGET_SEC, cls.BUDGET_SEC if seconds is None else seconds)
        try:
            for _ in range(cls.MAX_REDIRECTS):
                reply = net_guard.read_headers(url, deadline)
                if reply.status not in net_guard.REDIRECT_CODES or not reply.location:
                    return None
                url = urllib.parse.urljoin(url, reply.location)
                if cls.is_short_link(url):
                    continue
                return None if cls._host(url) in cls.HOSTS else cls._checked(url, deadline)
        except (net_guard.Unreachable, net_guard.BlockedAddress, ValueError):
            pass
        return None

    @staticmethod
    def _checked(url: str, deadline: float) -> str:
        _, host, port, _ = net_guard.split_target(url)
        try:
            net_guard.resolve_public(host, port, deadline)
        except net_guard.Unreachable:
            pass
        return url
