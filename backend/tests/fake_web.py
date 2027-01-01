import socket
import threading
import time
from typing import Dict, List, Tuple

from backend.app.core import net_guard

PUBLIC = "93.184.215.14"


class FakeWeb:
    """Answers for every site from this machine. Names and connections never leave it."""

    def __init__(self):
        self.addresses: Dict[str, List[str]] = {}
        self.pages: Dict[str, bytes] = {}
        self.lookups: List[str] = []
        self.dialed: List[Tuple[str, int]] = []
        self.requests: List[str] = []
        self.pause = 0.0
        self._server = socket.create_server(("127.0.0.1", 0))
        threading.Thread(target=self._serve, daemon=True).start()

    def redirect(self, link: str, target: str, code: int = 301) -> None:
        self.pages[link] = f"HTTP/1.1 {code} Moved\r\nServer: x\r\nLocation: {target}\r\n\r\n".encode()

    def answer(self, link: str, status: str, body: bytes = b"") -> None:
        self.pages[link] = f"HTTP/1.1 {status}\r\nContent-Type: text/html\r\n\r\n".encode() + body

    def lookup(self, host: str, port: int) -> List[str]:
        self.lookups.append(host)
        found = self.addresses.get(host, [PUBLIC])
        if callable(found):
            return found()
        return found

    def dial(self, address: str, port: int, timeout: float) -> socket.socket:
        self.dialed.append((address, port))
        return _connect(self._server.getsockname(), timeout)

    def _serve(self) -> None:
        while True:
            try:
                conn, _ = self._server.accept()
            except OSError:
                return
            threading.Thread(target=self._answer, args=(conn,), daemon=True).start()

    def _answer(self, conn: socket.socket) -> None:
        with conn:
            try:
                head = conn.recv(4096).decode()
                if not head:
                    return
                method, path, _ = head.split("\r\n")[0].split(" ")
                host = head.split("Host: ")[1].split("\r\n")[0]
                self.requests.append(f"{method} {host}{path}")
                page = self.pages.get(f"{method} {host}{path}") or self.pages.get(f"{host}{path}")
                page = page or b"HTTP/1.1 404 Not Found\r\n\r\n"
                if not self.pause:
                    conn.sendall(page)
                for byte in page if self.pause else b"":
                    conn.sendall(bytes([byte]))
                    time.sleep(self.pause)
            except OSError:
                pass

    def close(self) -> None:
        self._server.close()


_connect = socket.create_connection


class PlainTls:
    def wrap_socket(self, conn: socket.socket, server_hostname: str) -> socket.socket:
        return conn


def install(monkeypatch) -> FakeWeb:
    web = FakeWeb()
    monkeypatch.setattr(net_guard, "_lookup", web.lookup)
    monkeypatch.setattr(net_guard, "_dial", web.dial)
    monkeypatch.setattr(net_guard, "_TLS", PlainTls())
    return web
