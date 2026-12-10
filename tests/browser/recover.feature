Feature: Recover from a failed start
  See requirements/stories/006-recover-from-a-failed-start.md.

  Scenario: The provider returns after startup failed
    Given I unlocked Terminal and the provider is unavailable
    Then the canvas is empty and the failure has a Retry action
    When the provider comes back and I retry
    Then a single session opens and displays the fixture prompt
