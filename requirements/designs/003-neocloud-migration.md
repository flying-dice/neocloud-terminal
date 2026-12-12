---
type: design
---

# Terminal in Fleet

![Approved Terminal design on iPhone and iPad](images/approved-os27.png)

This is the Terminal comparison from the [approved OS 27 design packet](https://github.com/flying-dice/neocloud-apps/blob/bfb6c0c06ed44d9dfe0c6b226ed6769508f802b2/design/2026-12-03-migration-review/README.md). [Product owner approval](https://flying-dice.atlassian.net/browse/NEOC-580)

The Fleet window has a title, Session and session actions over one dark terminal. Touch keys remain visible on compact widths and on devices reporting touch input. The outer chrome follows the host appearance. Existing output stays visible during reconnect, after exit and when a replacement confirmation is open. Restart and multiline paste require confirmation with Cancel focused by default.

## Operator access

Terminal opens the operator-configured executable in the operator-configured directory on a PTY. The provider runs as its authorized host account and sets TERM to xterm-256color. Terminal starts directly with no app credential. Each browser document gets a random window identity kept in memory. A reload uses a new identity and closes the previous session where the browser can reach the host. The relay binds session operations to the window and refuses cross-origin browser requests. The provider is reached over loopback with its own credential. Opening takes no arguments. Terminal exposes no agent operations.

When no provider is reachable, Terminal shows the reason and Try Again without accepting terminal input. The terminal accepts input once the session opens. Browser text sizing scales with the page font size. After a session opens, the app polls for output, queues bounded input, sends size updates and resumes with the same output offset after a transient failure. If the host no longer recognizes the session, the current output remains readable and New Session starts fresh. The browser reports any unconfirmed in-flight write on disconnect. Input typed while away stays queued for reconnect.

## Qualified provider limits

The provider controls its simultaneous-session cap, lease, per-write cap and output ring. Configure no more than eight concurrent sessions and a lease of no more than three minutes. The browser queues up to 1 MiB of input. The initial PTY size is 80 × 24 until the browser's first measured resize. The provider accepts up to 500 columns by 200 rows. An exhausted host refuses new sessions. Configure a ring of 128 KiB or less, and allow 2 KiB input chunks. The ring must fit within the relay's 256 KiB response limit including base64 and framing. If the ring has dropped output, the terminal inserts a visible marker and continues at the provider's new offset. The browser retains 5,000 scrollback lines, subject to terminal emulation behavior.

The provider does not return executable and directory metadata. The Session sheet marks those fields as configured by the operator and reports the current size, terminal type and status.

## Fleet web implementation

The window is built as a Svelte app on the shared Fleet UI Kit and follows the approved card: the leading large title with Session, New Session and More in round glass, the canvas inset on the window, and the touch keys under it. In the dark appearance the window takes the card's navy, with the canvas darker inside a hairline rim. The canvas draws its colours and type from the Kit's console island, and from 700 points wide it uses the card's larger iPad type. Following the [portfolio decisions of 12 December 2026](https://github.com/flying-dice/neocloud-apps/blob/main/design/2026-12-12-portfolio-decisions.md), the Session sheet shows the shell and starting folder when the provider reports an authorized PTY scope with the session. This state is built and checked against a fixture provider that plays the card's login shell. The qualified provider reports no scope, so the release keeps “Set by the operator”. The live wiring is tracked in [NEOC-614](https://flying-dice.atlassian.net/browse/NEOC-614).

## Verification

The sealed preview passed eleven browser acceptance checks in Chromium and the same eleven in WebKit against the loopback API fixture. The original checks covered access controls, unavailable provider recovery, input and touch keys, resize, reconnect, ambiguous writes, replacement rollback, lease expiry and multiline paste. These checks exercise the packaged UI. On a separate disposable operator PTY, a Chromium window navigated away and the old session returned 404 within 900 ms.

The four captures show the installed PTY running the operator's fixed test program. The terminal canvas remains dark in both host appearances.

| Device | Light | Dark |
| --- | --- | --- |
| iPad | [Light window](images/terminal-fleet-ipad-light.png) | [Dark window](images/terminal-fleet-ipad-dark.png) |
| iPhone | [Light window](images/terminal-fleet-iphone-light.png) | [Dark window](images/terminal-fleet-iphone-dark.png) |

## Related

- [Product requirements](../index.md)
- [Terminal window](002-terminal-window.md)
- [Keep agents out of the terminal](../decisions/001-keep-agents-out-of-the-terminal.md)
