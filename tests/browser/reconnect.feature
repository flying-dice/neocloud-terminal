Feature: Keep going through a dropped connection
  See requirements/stories/007-keep-going-through-a-dropped-connection.md.

  Scenario: Output is briefly unavailable
    Given a working window has displayed its prompt
    When the output connection drops and I type a key
    Then the window reports the interruption and holds the input
    When the connection returns
    Then the same session displays the waiting output
    And the held key is sent only once

  Scenario: The acknowledgement of an accepted write is lost
    Given the fixture accepts the next key but cannot acknowledge it
    When I type the key
    Then Terminal says the key may have reached the shell
    And the accepted key is not replayed when I type another key
