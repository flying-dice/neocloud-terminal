Feature: Confirm a multi-line paste
  See requirements/stories/017-confirm-a-multi-line-paste.md.

  Scenario: Cancel then confirm the same paste
    Given a working Terminal window
    When I paste two lines and cancel
    Then the fixture receives nothing
    When I paste again and confirm
    Then the fixture receives those bytes once
