---
type: decision
decided_on: 2026-11-30
---

# Keep agents out of the terminal

Terminal registers no agent tools or MCP operations. A client that can reach the app can use its HTTP routes when the operator has configured a provider. The provider scopes each session to the originating window identifier.

## Rationale

The provider runs the configured process under the operator-selected host account. The operator chooses where callers can reach Terminal and whether to install a provider. A future agent-tool integration would need its own permissions and audit design.

## Related

- Story: [Let agents use the terminal](../stories/018-agents-and-shells.md)
- Design: [Terminal sessions](../designs/001-terminal-sessions.md)
- Design: [Terminal window](../designs/002-terminal-window.md)
