"""Serve the migration showcase over loopback with no external dependencies."""

import argparse
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import sqlite3
from urllib.parse import unquote

from migration import CANDIDATES, catalog, run_parity


HOST = "127.0.0.1"
MAX_BODY_BYTES = 4096
ASSET_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}


class ShowcaseHandler(BaseHTTPRequestHandler):
    static_root = Path(__file__).resolve().parent / "static"
    timeout = 5

    def _path(self) -> str | None:
        try:
            return unquote(self.path.partition("?")[0], errors="strict")
        except UnicodeDecodeError:
            return None

    def _send(self, status, body, content_type, *, allow=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if allow:
            self.send_header("Allow", allow)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, status, payload, *, allow=None):
        self._send(
            status, json.dumps(payload).encode("utf-8"), "application/json; charset=utf-8",
            allow=allow,
        )

    def _error(self, status, message, *, allow=None):
        self._json(status, {"error": message}, allow=allow)

    def _internal_error(self, exc):
        self.log_error("unable to serve showcase request (%s)", type(exc).__name__)
        self._error(HTTPStatus.INTERNAL_SERVER_ERROR, "The showcase could not load its data.")

    def _asset(self, path):
        name = "index.html" if path == "/" else path.removeprefix("/").removeprefix("static/")
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", name):
            self._error(HTTPStatus.NOT_FOUND, "Not found.")
            return
        content_type = ASSET_TYPES.get(Path(name).suffix)
        if not content_type or (name.endswith(".html") and name != "index.html"):
            self._error(HTTPStatus.NOT_FOUND, "Not found.")
            return

        asset = self.static_root / name
        try:
            if asset.is_symlink() or not asset.is_file():
                self._error(HTTPStatus.NOT_FOUND, "Not found.")
                return
            body = asset.read_bytes()
        except OSError as exc:
            self._internal_error(exc)
            return
        self._send(HTTPStatus.OK, body, content_type)

    def do_GET(self):
        path = self._path()
        if path is None:
            self._error(HTTPStatus.BAD_REQUEST, "Invalid URL.")
        elif path == "/api/catalog":
            try:
                data = catalog()
            except (OSError, ValueError) as exc:
                self._internal_error(exc)
                return
            self._json(HTTPStatus.OK, data)
        elif path == "/api/parity":
            self._error(HTTPStatus.METHOD_NOT_ALLOWED, "Use POST for parity checks.", allow="POST")
        else:
            self._asset(path)

    do_HEAD = do_GET

    def do_POST(self):
        path = self._path()
        if path is None:
            self._error(HTTPStatus.BAD_REQUEST, "Invalid URL.")
        elif path == "/api/catalog":
            self._error(HTTPStatus.METHOD_NOT_ALLOWED, "Use GET for the catalog.", allow="GET, HEAD")
        elif path != "/api/parity":
            self._error(HTTPStatus.NOT_FOUND, "Not found.")
        elif self.headers.get_content_type() != "application/json":
            self._error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "Use application/json.")
        elif self.headers.get("Transfer-Encoding"):
            self._error(HTTPStatus.BAD_REQUEST, "Transfer encoding is not supported.")
        else:
            self._run_parity_request()

    def _run_parity_request(self):
        lengths = self.headers.get_all("Content-Length", [])
        if not lengths:
            self._error(HTTPStatus.LENGTH_REQUIRED, "Content-Length is required.")
            return
        if len(lengths) != 1 or not re.fullmatch(r"[0-9]{1,10}", lengths[0]):
            self._error(HTTPStatus.BAD_REQUEST, "Invalid Content-Length.")
            return
        size = int(lengths[0])
        if size > MAX_BODY_BYTES:
            self._error(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "Request body is too large.")
            return

        try:
            body = self.rfile.read(size)
            if len(body) != size:
                self._error(HTTPStatus.BAD_REQUEST, "Incomplete request body.")
                return
            payload = json.loads(body.decode("utf-8"))
        except (ValueError, RecursionError):
            self._error(HTTPStatus.BAD_REQUEST, "Invalid JSON.")
            return
        except TimeoutError:
            self._error(HTTPStatus.REQUEST_TIMEOUT, "Timed out reading request body.")
            return
        if not isinstance(payload, dict) or payload.get("candidate") not in CANDIDATES:
            self._error(HTTPStatus.BAD_REQUEST, "candidate must be 'broken' or 'fixed'.")
            return

        try:
            result = run_parity(payload["candidate"])
        except (OSError, ValueError, sqlite3.Error) as exc:
            self._internal_error(exc)
            return
        self._json(HTTPStatus.OK, result)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765, help="loopback port (default: 8765)")
    args = parser.parse_args()
    if not 0 <= args.port <= 65535:
        parser.error("--port must be between 0 and 65535")

    try:
        server = ThreadingHTTPServer((HOST, args.port), ShowcaseHandler)
    except OSError as exc:
        parser.exit(1, f"Cannot listen on {HOST}:{args.port}: {exc.strerror}\n")

    with server:
        print(f"Migration showcase: http://{HOST}:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
