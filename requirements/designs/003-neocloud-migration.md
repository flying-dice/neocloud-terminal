---
type: design
---

# Terminal NeoCloud migration

![Approved Terminal design on iPhone and iPad](images/approved-os27.png)

This is the Terminal comparison from the [approved OS 27 design packet](https://github.com/flying-dice/neocloud-apps/blob/bfb6c0c06ed44d9dfe0c6b226ed6769508f802b2/design/2026-12-03-migration-review/README.md). [Product owner approval](https://flying-dice.atlassian.net/browse/NEOC-580)

## Terminal session startup state

The dark terminal canvas stays empty when a session provider is missing. The status bar says why and offers a retry. It accepts no input before a shell is available.

GET /api/session returns 503 with pty-provider-unavailable. No command, input, PTY or agent endpoints are registered.

## Host dependency

The local NeoCloud node at port 8080 reported no native modules in GET /api/platform and no configured adapters in GET /api/adapters. NeoCloud restricts host capabilities to operator-installed and granted native modules. The current Luau adapter port is for telemetry. [NeoCloud runtime and native modules](https://github.com/flying-dice/neoc/blob/ff2d67937474ae9700c2d4281f2576a8644ac9a5/crates/neocloud/README.md#native-modules)

**Missing functionality.** Starting, attaching and ending PTY sessions, input and output, touch keys, clipboard confirmations, resize, reconnect and session lifetime.

**Provider requirements.** An operator-installed and granted PTY provider which authenticates the authorized human principal, fixes its shell identity to the authorized host account, and scopes every session to its own window and node. Support bounded input and output, resize, reconnect leases and teardown. Do not expose a generic exec/run endpoint or any shell capability to agents.

The approved pictures show an operational host. Compare that state at matched iPhone and iPad viewports after the provider is available. The current browser state has separate recovery behavior.

## Framework7 implementation

Use Framework7 9.4.0 in its iOS theme. The Framework7 [iOS theme and dark mode](https://framework7.io/docs/color-themes), [Page](https://framework7.io/docs/page) and [Toolbar](https://framework7.io/docs/toolbar-tabbar) ground the dark canvas and bottom startup status. The canvas layout only positions that status beneath the empty terminal and does not implement terminal emulation.

## Verification

A scratch NeoCloud deployment and browser verified the empty canvas, missing-provider reason and retry at iPhone and iPad viewport dimensions. It also confirmed that the API exposes no shell-start POST endpoint and the browser accepts no command input.

## Related

- [Product requirements](../index.md)
- [Applicable story](../stories/006-recover-from-a-failed-start.md)
