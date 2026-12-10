Feature: Type and run commands
  See requirements/stories/002-type-and-run-commands.md.

  Scenario: Type in the Terminal window
    Given I have opened the fixed echo fixture
    When I type characters, Backspace and Return
    Then the fixture receives the keys in order and its echo is visible
