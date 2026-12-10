Feature: Leave no shells behind
  See requirements/stories/008-leave-no-shells-behind.md.

  Scenario: The provider no longer recognizes the window's leased session
    Given the window has output from a running session
    When its session expires at the provider
    Then the output remains readable and typing is ignored
    And New Session opens a fresh session
