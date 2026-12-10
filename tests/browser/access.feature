Feature: Keep terminal access private to the human window
  See requirements/stories/018-agents-and-shells.md.

  Scenario: Open and reload a Terminal window directly
    Given the operator-installed provider is available
    When I open Terminal and then reload the page
    Then each document opens its own session without prompting for an app credential
    And the old session closes when the browser reaches the provider on navigation

  Scenario: Keep session operations local to the originating window
    Given a running Terminal session
    When another window or browser origin tries to use the session
    Then it cannot read output, write input, resize or close the session
