---
type: design-note
status: "Decided by the product owner, 13 December 2026"
decided_on: 2026-12-13
---

# The More button the card does not draw

The approved card (`neocloud-apps/design/2026-12-03-migration-review/11-terminal.png`) draws two round buttons in the Terminal bar, Session (ⓘ) and New Session (+). The Fleet window draws a third, More (⋯), beside them on every size.

## Why it stays

Two stories need it, and their wording names the menu:

- [Copy and paste](../stories/010-copy-and-paste.md): "Paste in the More menu types the clipboard into the shell when a shell is running, and is unavailable otherwise." Copy, unavailable when nothing is selected, sits in the same menu.
- [Confirm before replacing a running shell](../stories/016-confirm-before-replacing-a-running-shell.md): "Choosing New Session… from the More menu while a shell is running asks 'Start a new session?'"

A touch screen has no Command-C or Command-V, and the card draws no other control that could hold Copy and Paste. The portfolio decision "A function the card does not draw" would otherwise forbid the bar item. The independent review of 12 December 2026 recorded this as finding R4.

## Ruling

The product owner ruled on 13 December 2026 ("Product owner rulings, 13 December 2026" in `neocloud-apps/design/2026-12-12-portfolio-decisions.md`) that controls a story needs and the card does not draw stay visible, Terminal's More button among them, with a design note naming the story. This note is that record. More keeps its menu: Copy (Command-C), Paste (Command-V) and New Session… (Command-N), as the [Terminal window](002-terminal-window.md) design describes.

## Related

- Design: [Terminal window](002-terminal-window.md), the row "Where Copy, Paste and New Session live".
- Design: [Terminal in Fleet](003-neocloud-migration.md).
- The same rulings keep Terminal's light chrome in the light appearance ([decision 004](../decisions/004-the-canvas-is-always-dark.md)); the card's navy chrome applies to the dark appearance.
