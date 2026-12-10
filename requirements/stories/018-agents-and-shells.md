---
type: story
importance: "Won't have"
---

# Let agents use the terminal

As an agent working for a person, I want to open and type into a shell, so that I can run commands myself.

## Acceptance criteria

- Terminal registers no agent tools or MCP operations.
- Clients that can reach the app can use its HTTP routes. The provider scopes each session to the originating window identifier.
- Terminal starts directly when the operator-installed provider is available. A missing provider shows a reason and Retry.
- Requests from another browser origin cannot start, read, change or close a session. Each new Terminal document has its own window identity.

## Related

- Design: [Terminal sessions](../designs/001-terminal-sessions.md)
- Decision: [Keep agents out of the terminal](../decisions/001-keep-agents-out-of-the-terminal.md)
