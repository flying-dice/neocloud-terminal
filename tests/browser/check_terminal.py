"""Exercise the built Terminal browser UI against the loopback API fixture."""
import argparse
from pathlib import Path
import re
from time import monotonic

from playwright.sync_api import expect, sync_playwright

from fixture import CODE, MOUNT, PROMPT, TerminalFixture, WRONG_CODE, serve

WIDE = {"width": 1024, "height": 768}
COMPACT = {"width": 320, "height": 560}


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


def unlock(page, code=CODE):
    field = element(page, "access-code")
    field.fill(code)
    element(page, "unlock").click()


def start(page):
    unlock(page)
    output(page, PROMPT)


def provider_retry(page, host):
    host.change(available=False)
    unlock(page)
    status = element(page, "status")
    expect(status).to_contain_text("The host provider is not answering.")
    expect(element(page, "retry")).to_be_visible()
    expect(element(page, "canvas")).not_to_contain_text(PROMPT)
    assert host.openings == []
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


def private_tailnet(page, host):
    output(page, PROMPT)
    expect(element(page, "access-code")).to_be_hidden()
    expect(element(page, "lock")).to_be_hidden()
    assert len(host.openings) == 1


def access_unconfigured(page, host):
    expect(element(page, "status")).to_contain_text(re.compile("access.*configur|configur.*access", re.I))
    expect(element(page, "retry")).to_be_visible()
    expect(element(page, "access-code")).to_be_hidden()
    assert host.openings == []
    host.change(access_configured=True)
    element(page, "retry").click()
    start(page)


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


def lock(page, host):
    expect(element(page, "access-code")).to_be_visible()
    assert host.openings == []
    unlock(page, WRONG_CODE)
    expect(element(page, "access-code")).to_be_visible()
    start(page)
    assert CODE not in page.locator("body").inner_text()
    assert page.evaluate("""code =>
        ![localStorage, sessionStorage].some(storage => Object.values(storage).includes(code))
    """, CODE), "access code was written to browser storage"
    expect(element(page, "access-code")).to_have_value("")
    element(page, "more").click()
    element(page, "lock").click()
    expect(element(page, "confirmation")).to_contain_text("Lock Terminal?")
    element(page, "confirm").click()
    expect(element(page, "access-code")).to_be_visible()
    wait_for_request(page, lambda: bool(host.closings))
    assert host.closings == host.openings
    page.reload()
    expect(element(page, "access-code")).to_be_visible()
    assert len(host.openings) == 1


CHECKS = (
    (private_tailnet, WIDE, True),
    (provider_retry, WIDE, True),
    (keyboard_input, WIDE, False),
    (touch_keys, COMPACT, True),
    (resize, WIDE, True),
    (reconnect, WIDE, True),
    (uncertain_write, WIDE, True),
    (replacement_rollback, WIDE, True),
    (expired_session, WIDE, True),
    (access_unconfigured, WIDE, True),
    (paste, WIDE, True),
    (lock, WIDE, False),
)


def run_check(browser, engine, public_dir, check, viewport, slash):
    host = TerminalFixture()
    host.change(access_configured=check is not access_unconfigured, private_tailnet=check is private_tailnet)
    with serve(public_dir, host) as origin:
        context = browser.new_context(viewport=viewport, has_touch=viewport == COMPACT)
        try:
            context.set_default_timeout(8000)
            page = context.new_page()
            errors = []

            def local_only(route):
                if CODE in route.request.url or WRONG_CODE in route.request.url:
                    errors.append("access code appeared in a request URL")
                    route.abort()
                    return
                if route.request.url.startswith(origin + "/"):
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
    for relative in ("index.html", "app.js", "app.css"):
        if not (args.public_dir / relative).is_file():
            parser.error(f"the extracted public directory is missing {relative}")
    for asset in args.public_dir.rglob("*"):
        if asset.is_file():
            data = asset.read_bytes()
            assert not any(marker.encode() in data for marker in (CODE, WRONG_CODE)), asset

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
