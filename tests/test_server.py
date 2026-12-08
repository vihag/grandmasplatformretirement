from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import unittest

from server import HOST, MAX_BODY_BYTES, ShowcaseHandler


class HTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        scratch = TemporaryDirectory()
        cls.addClassCleanup(scratch.cleanup)
        directory = Path(scratch.name)
        static_dir = directory / "static"
        static_dir.mkdir()
        (static_dir / "index.html").write_text("<h1>Showcase</h1>", encoding="utf-8")
        (static_dir / "app.js").write_text("void 0;", encoding="utf-8")
        (static_dir / "fixture.json").write_text("[]", encoding="utf-8")
        (directory / "private.js").write_text("void 'private';", encoding="utf-8")
        (static_dir / "linked.js").symlink_to(directory / "private.js")
        (static_dir / "loop.js").symlink_to("loop.js")

        class TestHandler(ShowcaseHandler):
            static_root = static_dir

            def log_message(self, *_):
                pass

        server = ThreadingHTTPServer((HOST, 0), TestHandler)
        cls.addClassCleanup(server.server_close)
        thread = Thread(target=server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True)
        thread.start()
        cls.addClassCleanup(thread.join, 2)
        cls.addClassCleanup(server.shutdown)
        cls.port = server.server_port

    def request(self, method, path, body=None, content_type=None):
        headers = {"Content-Type": content_type} if content_type else {}
        conn = HTTPConnection(HOST, self.port, timeout=2)
        try:
            conn.request(method, path, body=body, headers=headers)
            res = conn.getresponse()
            return res.status, dict(res.getheaders()), res.read()
        finally:
            conn.close()

    def test_serves_root_and_assets_and_head(self):
        status, headers, body = self.request("GET", "/?mode=session")
        self.assertEqual(status, 200)
        self.assertTrue(headers["Content-Type"].startswith("text/html"))
        self.assertEqual(body, b"<h1>Showcase</h1>")
        status, headers, body = self.request("GET", "/static/app.js")
        self.assertEqual(status, 200)
        self.assertTrue(headers["Content-Type"].startswith("text/javascript"))
        self.assertEqual(body, b"void 0;")
        status, headers, body = self.request("HEAD", "/app.js")
        self.assertEqual(status, 200)
        self.assertEqual(headers["Content-Length"], "7")
        self.assertEqual(body, b"")

    def test_other_workspace_files_and_escaping_symlinks_are_not_served(self):
        for path in (
            "/server.py", "/static/fixture.json", "/static/linked.js", "/static/loop.js",
            "/static/%2e%2e/private.js", "/private.js", "/static/%5cprivate.js",
        ):
            with self.subTest(path=path):
                self.assertEqual(self.request("GET", path)[0], 404)

    def test_catalog_and_parity_contract(self):
        status, headers, body = self.request("GET", "/api/catalog")
        self.assertEqual(status, 200)
        self.assertTrue(headers["Content-Type"].startswith("application/json"))
        data = json.loads(body)
        self.assertEqual(set(data), {"legacy_sql", "broken_sql", "fixed_sql", "diff"})
        self.assertTrue(all(isinstance(value, str) for value in data.values()))
        for candidate, passed, difference_count in [("broken", False, 1), ("fixed", True, 0)]:
            with self.subTest(candidate=candidate):
                status, _, body = self.request(
                    "POST", "/api/parity", json.dumps({"candidate": candidate}), "application/json",
                )
                self.assertEqual(status, 200)
                result = json.loads(body)
                self.assertEqual(set(result), {"candidate", "passed", "expected", "actual", "differences"})
                self.assertEqual(result["candidate"], candidate)
                self.assertIs(result["passed"], passed)
                self.assertEqual(len(result["differences"]), difference_count)

    def test_rejects_wrong_methods_and_unknown_paths(self):
        status, headers, _ = self.request("GET", "/api/parity")
        self.assertEqual((status, headers["Allow"]), (405, "POST"))
        status, headers, _ = self.request("POST", "/api/catalog")
        self.assertEqual((status, headers["Allow"]), (405, "GET, HEAD"))
        self.assertEqual(self.request("GET", "/api/unknown")[0], 404)
        self.assertEqual(self.request("POST", "/api/unknown")[0], 404)

    def test_rejects_wrong_content_type_and_oversized_requests(self):
        body = '{"candidate":"fixed"}'
        self.assertEqual(self.request("POST", "/api/parity", body, "text/plain")[0], 415)
        self.assertEqual(
            self.request("POST", "/api/parity", " " * (MAX_BODY_BYTES + 1), "application/json")[0],
            413,
        )

    def test_rejects_invalid_json_and_invalid_candidate(self):
        for payload in (
            b"{", b"\xff", "[]", '{"candidate":"other"}', '{"candidate":{}}', "{}",
            "[" * 1100 + "]" * 1100,
        ):
            with self.subTest(payload=payload):
                status, _, body = self.request("POST", "/api/parity", payload, "application/json")
                self.assertEqual(status, 400)
                self.assertIsInstance(json.loads(body)["error"], str)
