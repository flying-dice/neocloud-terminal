"""Loopback model of the qualified Terminal app API. It only echoes fixed test bytes."""
from base64 import b64decode, b64encode
from contextlib import contextmanager, suppress
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import re
from threading import Condition, Thread
from urllib.parse import parse_qs, urlsplit

MOUNT = "/apps/terminal"
PROMPT = "fixture ready"
UNAVAILABLE = {"code": "pty-provider-unavailable", "error": "The host provider is not answering."}

# A provider with an authorized PTY scope (NEOC-614) opens the person's login shell and reports it. The qualified
# provider runs the operator's fixed program and reports no scope.
CARD_SCOPE = {"shell": "/bin/zsh", "directory": "/Users/sam"}


def _prompt(path):
    return f"\x1b[32msam@atlas\x1b[0m \x1b[34m{path}\x1b[0m \x1b[90m%\x1b[0m "


# The approved card's session, as such a shell would print it (fixed bytes; nothing is run).
CARD_OUTPUT = "\r\n".join((
    "\x1b[90mLast login: Thu Dec 3 at 09:38\x1b[0m", "",
    _prompt("~") + "pwd", "/Users/sam", "",
    _prompt("~") + "cd Projects/atlas",
    _prompt("~/Projects/atlas") + "ls",
    "README.md  \x1b[34mSources\x1b[0m  \x1b[34mTests\x1b[0m  \x1b[34mdocs\x1b[0m", "",
    _prompt("~/Projects/atlas") + "git status --short",
    " \x1b[32mM\x1b[0m README.md", "\x1b[34m??\x1b[0m docs/rollout.md", "",
    _prompt("~/Projects/atlas"),
)).encode()


class TerminalFixture:
    def __init__(self):
        self.changed = Condition()
        self.available = True
        self.connected = True
        self.openings = []
        self.closings = []
        self.writes = []
        self.sizes = []
        self.output = bytearray()
        self.window = None
        self.session = None
        self.disconnected_polls = 0
        self.refuse_close = False
        self.lose_next_ack = False
        self.scope = None
        self.greeting = f"{PROMPT}\r\n".encode()

    def change(self, **state):
        with self.changed:
            for name, value in state.items():
                setattr(self, name, value)
            self.changed.notify_all()

    def append(self, data):
        with self.changed:
            self.output.extend(data)
            self.changed.notify_all()

    def reply(self, method, url, body, headers):
        with self.changed:
            result = self.dispatch(method, url, body, headers)
            self.changed.notify_all()
            return result

    def dispatch(self, method, url, body, headers):
        path = url.path.removeprefix(MOUNT)
        assert headers.get("Authorization") is None, "Browser supplied an app credential"
        if headers.get("Sec-Fetch-Site") not in (None, "same-origin"):
            return 403, {"code": "wrong-origin"}
        if not self.available:
            return 503, UNAVAILABLE
        if (method, path) == ("GET", "/api/session"):
            return 200, {"available": True}
        window = headers.get("x-window", "")
        if not re.fullmatch(r"[0-9a-f]{32}", window):
            return 400, {"code": "bad-window"}
        if (method, path) == ("POST", "/api/session"):
            if body not in (None, {}):
                return 422, {"code": "no-options"}
            same = self.session is not None and self.window == window
            if not same:
                self.session = f"fixture-{len(self.openings) + 1}"
                self.window = window
                self.output = bytearray(self.greeting)
            self.openings.append(self.session)
            reply = {"id": self.session, "reconnected": same}
            if self.scope is not None:
                reply["scope"] = self.scope
            return (200 if same else 201), reply

        if self.session is None or self.window != window:
            return 404, {"code": "no-such-session"}
        base = f"/api/session/{self.session}"
        if (method, path) == ("GET", f"{base}/output"):
            return self.poll(int(parse_qs(url.query).get("after", ["0"])[0]))
        if (method, path) == ("POST", f"{base}/input"):
            raw = b64decode(body["data"], validate=True)
            if len(raw) > 4096:
                return 413, {"error": "input-too-large", "max": 4096}
            self.writes.append(raw)
            # Show a deterministic response to a sentinel. No input is interpreted as an instruction.
            if b"".join(self.writes).endswith(b"abc\x7f\r"):
                self.output.extend(b"fixture saw typing\r\n")
            if self.lose_next_ack:
                self.lose_next_ack = False
                return 503, UNAVAILABLE
            return 200, {"accepted": len(raw)}
        if (method, path) == ("POST", f"{base}/resize"):
            rows, cols = body.get("rows"), body.get("cols")
            if type(rows) is not int or type(cols) is not int or not (1 <= rows <= 200 and 1 <= cols <= 500):
                return 422, {"error": "bad-size"}
            self.sizes.append((rows, cols))
            return 200, {"rows": rows, "cols": cols}
        if (method, path) == ("DELETE", base):
            if self.refuse_close:
                return 503, UNAVAILABLE
            self.closings.append(self.session)
            self.session = None
            return 200, {"closed": True, "exit": 0}
        return 404, {"error": "Not found."}

    def poll(self, after):
        self.changed.wait_for(lambda: not self.connected or len(self.output) > after or self.session is None, 0.15)
        if not self.connected:
            self.disconnected_polls += 1
            return 503, UNAVAILABLE
        data = b64encode(self.output[after:]).decode()
        return 200, {"from": after, "next": len(self.output), "data": data,
                     "state": "running", "exit": None, "truncated": False}


@contextmanager
def serve(public_dir, fixture):
    class Handler(SimpleHTTPRequestHandler):
        def translate_path(self, path):
            return super().translate_path(path.removeprefix(MOUNT))

        def log_message(self, *_):
            pass

        def dispatch(self):
            url = urlsplit(self.path)
            if url.path.startswith(f"{MOUNT}/api/"):
                size = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(size)) if size else None
                status, result = fixture.reply(self.command, url, body, self.headers)
                data = json.dumps(result).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Cache-Control", "no-store")
                with suppress(ConnectionError):
                    self.end_headers()
                    self.wfile.write(data)
            elif self.command == "GET" and (url.path == MOUNT or url.path.startswith(f"{MOUNT}/")):
                if url.path in (MOUNT, f"{MOUNT}/"):
                    self.path = f"{MOUNT}/index.html"
                super().do_GET()
            else:
                self.send_error(404)

        do_GET = do_POST = do_DELETE = dispatch

    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=public_dir)) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            thread.join()
