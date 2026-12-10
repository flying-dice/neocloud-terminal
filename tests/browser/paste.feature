Feature: Confirm a multi-line paste
  See requirements/stories/017-confirm-a-multi-line-paste.md.

  Scenario: Cancel a multiline paste and immediately confirm different text
    Given a working Terminal window
    When I paste two lines, cancel, and immediately paste three different lines
    Then the new confirmation asks about three lines
    And the fixture receives nothing until I confirm
    When I confirm the second paste
    Then the fixture receives only the second paste, exactly once
