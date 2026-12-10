Feature: Follow the window size
  See requirements/stories/004-follow-the-window-size.md.

  Scenario: Resize an attached window
    Given Terminal has started a session and reported its size
    When I shrink the viewport
    Then the session receives its updated size within the valid bounds
