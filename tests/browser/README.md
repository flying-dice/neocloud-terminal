# Terminal browser acceptance

The browser workflow builds once on Linux with Node 22. A pinned neoc release
seals the app, then Chromium and WebKit exercise the exact same extracted public
assets. The loopback fixture mirrors the qualified Terminal app API with in-memory
sessions and synthetic output. It launches no subprocesses and stores no real
credentials. Host-provider qualification is a separate check.

The `authorized_scope` case serves the approved card's session from a provider
model that reports an authorized PTY scope (shell and starting folder,
NEOC-614). The qualified provider reports none, and the other cases check that
the Session sheet says the operator sets them.

To run against an extracted archive, install `requirements.txt` in a virtual
environment, run `python -m playwright install chromium webkit`, then run
`python tests/browser/check_terminal.py --browser chromium --public-dir <extracted>/public`.
Repeat with `--browser webkit`.
