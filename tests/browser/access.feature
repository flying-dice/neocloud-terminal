Feature: Keep terminal access private to the human window
  See requirements/stories/018-agents-and-shells.md.

  Scenario: Unlock and lock Terminal on a public mount
    Given Terminal is locked
    Then no session opens
    When I supply the window's valid code
    Then the code is absent from the public assets and UI
    When I lock Terminal again
    Then it stops accepting input and closes the session

  Scenario: The deployment has no configured access code
    Given access is not configured on the deployment
    Then Terminal explains what the operator needs to configure
    And no session opens
