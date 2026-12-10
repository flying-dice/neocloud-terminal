Feature: Confirm before replacing a running shell
  See requirements/stories/016-confirm-before-replacing-a-running-shell.md.

  Scenario: The old session stays open when the host refuses to close it
    Given a working Terminal window
    When I confirm New Session and the host cannot close the session
    Then the previous output stays visible and no replacement opens
    When I confirm New Session again and the host accepts the close
    Then the replacement opens and previous output is cleared
