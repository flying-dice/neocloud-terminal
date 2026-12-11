Feature: Follow the window size
  See requirements/stories/004-follow-the-window-size.md.

  Scenario: Resize an attached window
    Given Terminal has started a session and reported its size
    When I shrink the viewport
    Then the session receives its updated size within the valid bounds

  Scenario: Measure the first grid after xterm renders
    Given the canvas has settled and xterm has no character cell measurements yet
    When the measurements become available and Terminal renders fresh output
    Then the session receives the measured grid with the viewport unchanged
    And the Session sheet shows the same dimensions
