Feature: Reach the keys a touch screen lacks
  See requirements/stories/011-reach-keys-a-touch-screen-lacks.md.

  Scenario: Use the key bar at the narrowest width
    Given I open a session in a 320 point touch viewport
    Then all seven keys fit and have 44 by 44 point hit areas
    When I tap an arrow and hold Ctrl for one key
    Then the fixture receives the arrow and only one control chord
