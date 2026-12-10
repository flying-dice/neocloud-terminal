---
type: story
importance: "Won't have"
---

# Let agents use the terminal

As an agent working for a person, I want to open and type into a shell, so that I can run commands myself.

## Acceptance criteria

- Not planned. Terminal offers no operation to agents: they cannot open, write to, read or close a shell.
- Every operation of the terminal service is private to the Terminal window.
- In private-tailnet mode, Terminal starts directly when the scoped provider is available. It shows a reason and retry when the provider is unavailable. Browser session changes require the configured app origin. The existing per-window boundary applies in both deployment modes.

## Related

- Design: [Terminal sessions](../designs/001-terminal-sessions.md)
- Decision: [Keep agents out of the terminal](../decisions/001-keep-agents-out-of-the-terminal.md)
