"""Exercise the built Terminal browser UI against the loopback API fixture."""
import argparse
from pathlib import Path
import re
from time import monotonic

from playwright.sync_api import expect, sync_playwright

from fixture import CARD_OUTPUT, CARD_SCOPE, MOUNT, PROMPT, TerminalFixture, serve

WIDE = {"width": 1024, "height": 768}
COMPACT = {"width": 320, "height": 560}
LARGE_TABLET = {"width": 1032, "height": 1376}
# The approved card's output rows: 29 pt apart in 17 pt type on the iPad (and the desktop, the iPad scaled up), 23.5 pt
# apart in 13 pt type on the phone, as the console island declares them.
CARD_ROWS = ((834, 1194, 17, 29), (980, 640, 17, 29), (1032, 1376, 17, 29), (1280, 900, 17, 29), (1376, 1032, 17, 29),
             (393, 852, 13, 23.5), (360, 740, 13, 23.5))
ROW_PITCH = """() => {
    const rows = [...document.querySelectorAll('[data-testid="terminal-canvas"] .xterm-rows > div')]
        .map(row => row.getBoundingClientRect().top);
    const style = getComputedStyle(document.querySelector('[data-testid="terminal-screen"]'));
    return {width: innerWidth, rows: rows.length, pitch: (rows[rows.length - 1] - rows[0]) / (rows.length - 1),
            declared: parseFloat(style.lineHeight), size: parseFloat(style.fontSize),
            // Rows fall on whole device pixels: 23.5 pt is 47 pixels at 2x and 24 at 1x.
            drawn: Math.round(parseFloat(style.lineHeight) * devicePixelRatio) / devicePixelRatio};
}"""

# Hold xterm's fit until the test releases it: the bundle's FitAddon.proposeDimensions answers nothing until then.
DELAYED_FIT_STATE = "window.terminalFitFixture = { blocked: 0, ready: false };"
DELAYED_FIT_PATCH = ("proposeDimensions(){", "proposeDimensions(){if(!window.terminalFitFixture.ready){"
                     "window.terminalFitFixture.blocked++;return}")


def wait_for_request(page, predicate):
    # Yield to Playwright's event loop so its loopback-only route guard can dispatch requests.
    deadline = monotonic() + 8
    while not predicate():
        if monotonic() >= deadline:
            raise AssertionError("expected fixture request did not arrive")
        page.wait_for_timeout(25)


def element(page, name):
    return page.get_by_test_id(f"terminal-{name}")


def output(page, message):
    # xterm owns these accessible lines and supplies their roles.
    expect(element(page, "canvas").get_by_role("listitem").filter(has_text=message)).to_be_visible()


def start(page):
    output(page, PROMPT)


def provider_retry(page, host):
    status = element(page, "status")
    expect(status).to_contain_text("The host provider is not answering.")
    expect(element(page, "retry")).to_be_visible()
    expect(element(page, "canvas")).not_to_contain_text(PROMPT)
    assert host.openings == []
    page.set_viewport_size({"width": 320, "height": 320})
    message = element(page, "message").bounding_box()
    retry = element(page, "retry").bounding_box()
    assert retry["y"] >= message["y"] + message["height"], (message, retry)
    host.change(available=True)
    element(page, "retry").click()
    output(page, PROMPT)
    assert len(host.openings) == 1


def keyboard_input(page, host):
    start(page)
    page.keyboard.press("F6")
    expect(element(page, "session-info")).to_be_focused()
    page.keyboard.press("F6")
    expect(element(page, "input")).to_be_focused()
    page.keyboard.type("abc")
    page.keyboard.press("Backspace")
    page.keyboard.press("Enter")
    output(page, "fixture saw typing")
    assert b"".join(host.writes) == b"abc\x7f\r"
    expect(element(page, "keys")).to_be_hidden()


def touch_keys(page, host):
    start(page)
    for width, height in ((834, 1194), (852, 393), (393, 852)):
        page.set_viewport_size({"width": width, "height": height})
        expect(element(page, "keys")).to_be_visible()
    page.set_viewport_size(COMPACT)
    keys = ("esc", "tab", "ctrl", "up", "down", "left", "right")
    for key in keys:
        control = element(page, f"key-{key}")
        expect(control).to_be_visible()
        bounds = control.bounding_box()
        assert bounds["width"] >= 44 and bounds["height"] >= 44, (key, bounds)
        assert bounds["x"] >= 0 and bounds["x"] + bounds["width"] <= COMPACT["width"], (key, bounds)
    element(page, "key-up").tap()
    ctrl = element(page, "key-ctrl")
    ctrl.tap()
    expect(ctrl).to_have_attribute("aria-pressed", "true")
    page.keyboard.press("l")
    expect(ctrl).to_have_attribute("aria-pressed", "false")
    page.keyboard.press("l")
    expected = b"\x1b[A\x0cl"
    wait_for_request(page, lambda: len(b"".join(host.writes)) >= len(expected))
    assert b"".join(host.writes) == expected


def responsive_chrome(page, host):
    start(page)
    for width, height, shows_keys in ((980, 640, False), (834, 1194, False), (700, 640, False),
                                      (699, 640, True), (393, 852, True), (320, 320, True)):
        page.set_viewport_size({"width": width, "height": height})
        # The terminal consumes visualViewport height on its resize event. Check
        # geometry after the page has applied the new height, not the old frame.
        page.wait_for_function(
            """height => Math.abs(document.querySelector('[data-testid="terminal-workspace"]')
                .getBoundingClientRect().height - height) <= 1""",
            arg=height,
        )
        keys = element(page, "keys")
        if shows_keys:
            expect(keys).to_be_visible()
        else:
            expect(keys).to_be_hidden()

        title = element(page, "title").bounding_box()
        screen = element(page, "screen").bounding_box()
        toolbar = element(page, "toolbar").bounding_box()
        assert screen["x"] >= 0 and screen["x"] + screen["width"] <= width, (width, height, screen)
        assert screen["y"] >= toolbar["y"] + toolbar["height"], (width, height, screen, toolbar)
        assert screen["y"] + screen["height"] <= height, (width, height, screen)
        assert title["x"] < screen["x"] + 8, (width, height, title, screen)
        # The title is never cut short beside the three round buttons (an inline title at the 320 minimum).
        assert element(page, "title").evaluate("e => e.scrollWidth <= e.clientWidth"), (width, height)
        for name in ("session-info", "new-session", "more"):
            control = element(page, name).bounding_box()
            icon = element(page, f"{name}-icon").bounding_box()
            assert min(control["width"], control["height"]) >= 44, control
            assert title["x"] + title["width"] <= control["x"], (title, control)
            for position, size in (("x", "width"), ("y", "height")):
                control_center = control[position] + control[size] / 2
                icon_center = icon[position] + icon[size] / 2
                assert abs(control_center - icon_center) <= 1, (name, control, icon)


def resize(page, host):
    start(page)
    wait_for_request(page, lambda: bool(host.sizes))
    rows, cols = host.sizes[-1]
    page.set_viewport_size({"width": 640, "height": 480})
    wait_for_request(page, lambda: any(r < rows and c < cols for r, c in host.sizes))
    assert all(2 <= r <= 200 and 2 <= c <= 500 for r, c in host.sizes)
    rows, cols = host.sizes[-1]
    element(page, "session-info").click()
    expect(element(page, "size")).to_contain_text(re.compile(rf"{cols}\D+{rows}"))
    # The qualified provider reports no PTY scope: the operator chooses the program and its folder.
    expect(element(page, "shell")).to_have_text("Set by the operator")
    expect(element(page, "directory")).to_have_text("Set by the operator")


def authorized_scope(page, host):
    """A provider with an authorized PTY scope (NEOC-614) reports the login shell and folder the card shows."""
    output(page, "Last login: Thu Dec 3 at 09:38")
    output(page, "docs/rollout.md")
    element(page, "session-info").click()
    sheet = element(page, "session-sheet")
    expect(sheet).to_be_visible()
    expect(element(page, "shell")).to_have_text(CARD_SCOPE["shell"])
    expect(element(page, "directory")).to_have_text(CARD_SCOPE["directory"])
    expect(element(page, "info-state")).to_have_text("Running")
    expect(element(page, "done")).to_be_focused()
    page.keyboard.press("Enter")
    expect(sheet).to_be_hidden()
    expect(element(page, "input")).to_be_focused()


def row_pitch(page, host):
    """xterm draws its rows at the console's declared line height, which is the card's pitch, at every size class."""
    output(page, "docs/rollout.md")
    for width, height, size, pitch in CARD_ROWS:
        page.set_viewport_size({"width": width, "height": height})
        deadline = monotonic() + 4
        while True:
            measured = page.evaluate(ROW_PITCH)
            settled = measured["width"] == width and abs(measured["pitch"] - measured["drawn"]) <= 0.05
            if settled or monotonic() >= deadline:
                break
            page.wait_for_timeout(25)
        assert measured["size"] == size and measured["declared"] == pitch, (width, measured)
        assert measured["rows"] > 2 and abs(measured["pitch"] - measured["drawn"]) <= 0.05, (width, measured)


def late_initial_fit(page, host):
    start(page)
    expect(element(page, "input")).to_be_focused()
    page.wait_for_function("window.terminalFitFixture.blocked > 0")
    page.evaluate("""() => new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)))""")
    assert host.sizes == []
    canvas = element(page, "canvas").bounding_box()

    page.evaluate("window.terminalFitFixture.ready = true")
    # New output redraws xterm while the browser viewport and canvas stay fixed.
    marker = "fixture renderer metrics ready"
    host.append(f"{marker}\r\n".encode())
    output(page, marker)
    wait_for_request(page, lambda: bool(host.sizes))
    rows, cols = host.sizes[-1]
    assert cols > 80 and rows > 24, (cols, rows)
    assert element(page, "canvas").bounding_box() == canvas
    element(page, "session-info").tap()
    expect(element(page, "size")).to_contain_text(re.compile(rf"{cols}\D+{rows}"))


def reconnect(page, host):
    start(page)
    host.change(connected=False)
    expect(element(page, "status")).to_contain_text(re.compile("away|connection|answering", re.I))
    page.keyboard.press("z")
    assert host.writes == []
    host.append(b"fixture while away\r\n")
    host.change(connected=True)
    output(page, "fixture while away")
    output(page, PROMPT)
    # A subsequent key establishes that the queue drained without replay.
    page.keyboard.press("q")
    wait_for_request(page, lambda: len(b"".join(host.writes)) >= 2)
    assert b"".join(host.writes) == b"zq"
    assert len(set(host.openings)) == 1


def uncertain_write(page, host):
    start(page)
    host.change(lose_next_ack=True)
    page.keyboard.press("z")
    expect(element(page, "notice")).to_contain_text("may have reached the shell")
    assert b"".join(host.writes) == b"z"
    page.keyboard.press("q")
    wait_for_request(page, lambda: len(b"".join(host.writes)) >= 2)
    assert b"".join(host.writes) == b"zq"


def replacement_rollback(page, host):
    start(page)
    host.append(b"fixture from previous session\r\n")
    output(page, "fixture from previous session")

    def replace():
        element(page, "new-session").click()
        expect(element(page, "confirmation")).to_be_visible()
        expect(element(page, "cancel")).to_be_focused()
        element(page, "confirm").click()

    host.change(refuse_close=True)
    replace()
    expect(element(page, "notice")).to_contain_text("previous session could not be closed")
    output(page, "fixture from previous session")
    assert len(host.openings) == 1 and host.closings == []

    host.change(refuse_close=False)
    replace()
    wait_for_request(page, lambda: len(host.openings) == 2)
    output(page, PROMPT)
    expect(element(page, "canvas")).not_to_contain_text("fixture from previous session")
    assert host.closings == host.openings[:1]
    assert len(set(host.openings)) == 2


def expired_session(page, host):
    start(page)
    host.append(b"fixture before expiry\r\n")
    output(page, "fixture before expiry")
    host.change(session=None)
    expect(element(page, "status")).to_contain_text(re.compile("session has ended", re.I))
    output(page, "fixture before expiry")
    page.keyboard.press("z")
    element(page, "restart").click()
    wait_for_request(page, lambda: len(host.openings) == 2)
    output(page, PROMPT)
    expect(element(page, "canvas")).not_to_contain_text("fixture before expiry")
    assert host.writes == []


def window_isolation(page, host):
    start(page)
    uri = page.url.rstrip('/') + '/api/session/' + host.session
    for method, target, body in (
        ('GET', uri + '/output?after=0', None),
        ('POST', uri + '/input', {'data': 'YWJj'}),
        ('POST', uri + '/resize', {'rows': 24, 'cols': 80}),
        ('DELETE', uri, None),
    ):
        wrong_window = page.request.fetch(target, method=method, headers={'x-window': 'f' * 32}, data=body)
        assert wrong_window.status == 404, (method, target, wrong_window.status)
        foreign_site = page.request.fetch(target, method=method, headers={
            'x-window': host.window, 'Sec-Fetch-Site': 'cross-site',
        }, data=body)
        assert foreign_site.status == 403, (method, target, foreign_site.status)
    foreign_open = page.request.post(page.url.rstrip('/') + '/api/session', headers={
        'x-window': 'f' * 32, 'Sec-Fetch-Site': 'cross-site',
    }, data={})
    assert foreign_open.status == 403
    assert host.closings == [] and host.writes == [] and len(host.openings) == 1


def paste(page, host):
    start(page)
    canvas = element(page, "canvas")
    confirmation = element(page, "confirmation")
    cancel = element(page, "cancel")

    def paste_text(text, *, cancel_first=False):
        # Keep the fast path in one browser task so the first dialog's close event
        # cannot run between cancellation and opening the second confirmation.
        canvas.evaluate("""(canvas, {text, cancel}) => {
            if (cancel) cancel.click();
            const target = canvas.contains(document.activeElement) ? document.activeElement : canvas;
            const clipboardData = new DataTransfer();
            clipboardData.setData('text/plain', text);
            target.dispatchEvent(new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData}));
        }""", {"text": text, "cancel": cancel.element_handle() if cancel_first else None})

    paste_text("discard first\r\ndiscard second\r")
    expect(confirmation).to_contain_text("2 lines")
    assert host.writes == []
    paste_text("fixture first\r\nfixture second\rfixture third\r", cancel_first=True)
    expect(confirmation).to_contain_text("3 lines")
    assert host.writes == []
    element(page, "confirm").click()
    expect(element(page, "confirmation")).to_be_hidden()
    # A subsequent key verifies no extra paste is queued ahead of it.
    expect(element(page, "input")).to_be_focused()
    page.keyboard.press("q")
    encoded = b"fixture first\nfixture second\nfixture third\nq"
    wait_for_request(page, lambda: b"q" in b"".join(host.writes))
    assert b"".join(host.writes).replace(b"\r\n", b"\n").replace(b"\r", b"\n") == encoded


def direct_window(page, host):
    start(page)
    first = host.window
    expect(page.locator('input[type=password]')).to_have_count(0)
    assert page.evaluate('localStorage.length === 0 && sessionStorage.length === 0')
    # Navigation may discard a keepalive request. Exercise pagehide while the browser
    # can still deliver it, then reload to verify the next document starts fresh.
    page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide'))")
    wait_for_request(page, lambda: bool(host.closings))
    assert host.closings == host.openings
    page.reload()
    start(page)
    assert len(host.openings) == 2 and host.window != first


CHECKS = (
    (provider_retry, WIDE, True),
    (keyboard_input, WIDE, False),
    (touch_keys, COMPACT, True),
    (responsive_chrome, WIDE, True),
    (resize, WIDE, True),
    (authorized_scope, LARGE_TABLET, True),
    (row_pitch, LARGE_TABLET, True),
    (row_pitch, WIDE, True),
    (late_initial_fit, LARGE_TABLET, True),
    (reconnect, WIDE, True),
    (uncertain_write, WIDE, True),
    (replacement_rollback, WIDE, True),
    (expired_session, WIDE, True),
    (window_isolation, WIDE, True),
    (paste, WIDE, True),
    (direct_window, WIDE, False),
)


def run_check(browser, engine, public_dir, check, viewport, slash):
    host = TerminalFixture()
    host.change(available=check is not provider_retry)
    if check in (authorized_scope, row_pitch):
        host.change(scope=CARD_SCOPE, greeting=CARD_OUTPUT)
    with serve(public_dir, host) as origin:
        large_tablet = viewport == LARGE_TABLET
        context = browser.new_context(viewport=viewport, has_touch=viewport == COMPACT or large_tablet,
                                      is_mobile=large_tablet, device_scale_factor=2 if large_tablet else 1)
        try:
            context.set_default_timeout(8000)
            if check is late_initial_fit:
                context.add_init_script(DELAYED_FIT_STATE)
            page = context.new_page()
            errors = []

            def local_only(route):
                if check is late_initial_fit and re.search(r"/assets/[^/]+\.js$", route.request.url):
                    bundle = route.fetch().text()
                    assert bundle.count(DELAYED_FIT_PATCH[0]) == 1, "expected one FitAddon in the bundle"
                    route.fulfill(body=bundle.replace(*DELAYED_FIT_PATCH), content_type="text/javascript")
                elif route.request.url.startswith(origin + "/"):
                    route.continue_()
                else:
                    errors.append("unexpected request outside the loopback fixture")
                    route.abort()

            context.route("**/*", local_only)
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("response", lambda response: errors.append(f"missing asset {response.url}")
                    if response.status >= 400 and "/api/" not in response.url else None)
            page.goto(origin + MOUNT + ("/" if slash else ""))
            check(page, host)
            assert not errors, errors
            print(f"{engine}: {check.__name__} passed", flush=True)
        finally:
            context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chromium", "webkit"), required=True)
    parser.add_argument("--public-dir", type=Path, required=True)
    parser.add_argument("--executable", type=Path, help="use a locally installed browser executable")
    args = parser.parse_args()
    if not (args.public_dir / "index.html").is_file() or not any((args.public_dir / "assets").glob("*.js")):
        parser.error("the extracted public directory is missing index.html or its assets")

    failures = []
    with sync_playwright() as playwright:
        browser = getattr(playwright, args.browser).launch(executable_path=args.executable)
        try:
            for check, viewport, slash in CHECKS:
                try:
                    run_check(browser, args.browser, args.public_dir, check, viewport, slash)
                except Exception as failure:
                    message = f"{args.browser}: {check.__name__}: {failure}"
                    failures.append(message)
                    print(message, flush=True)
        finally:
            browser.close()
    if failures:
        raise AssertionError("\n\n".join(failures))


if __name__ == "__main__":
    main()
