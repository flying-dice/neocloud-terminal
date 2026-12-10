# Terminal browser acceptance

The browser workflow builds once on Linux with Node 22. A pinned neoc release
seals the app, then Chromium and WebKit exercise the exact same extracted public
assets. The loopback fixture mirrors the qualified Terminal app API with in-memory
sessions and synthetic output. It launches no subprocesses and stores no real
credentials. Host-provider qualification is a separate check.

To run against an extracted archive, install `requirements.txt` in a virtual
environment, run `python -m playwright install chromium webkit`, then run
`python tests/browser/check_terminal.py --browser chromium --public-dir <extracted>/public`.
Repeat with `--browser webkit`.
